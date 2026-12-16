"""Integration tests for the Compose dev override (hot reload) and the
production-like configuration. They build and run real containers, so they are
excluded from the default test run; run them with ``pytest -m integration``.

The tests share one Compose project and run in definition order: first the
production-like stack, then a switch to the dev override, then the reload checks.
"""

import contextlib
import json
import os
import shutil
import socket
import subprocess
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import pytest

pytestmark = pytest.mark.integration

ROOT = Path(__file__).resolve().parents[2]
DUMMY_ENV = "CHEDDAR_IMAP_USER=ci@example.com\nCHEDDAR_IMAP_PASSWORD=not-a-real-password\n"
PROBE_ROUTE = (
    "\n\n@app.get('/_hot_reload_probe')\n"
    "def _hot_reload_probe() -> dict[str, str]:\n"
    "    return {'probe': 'ok'}\n"
)
# Not a comment: Vite strips comments when it transforms the module.
UI_MARKER = "HOT_RELOAD_MARKER"


PROBE_UI_FILE = (
    f"grep -c {UI_MARKER} /ui/src/App.tsx; stat -c '%i %s %y' /ui/src/App.tsx; "
    "ps -o pid,args | grep -i vite | grep -v grep")


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class Stack:
    def __init__(self):
        self.project = f"cheddar-it-{uuid.uuid4().hex[:8]}"
        self.api_port, self.ui_port = free_port(), free_port()
        self.env = {
            **os.environ,
            "CHEDDAR_API_PORT": str(self.api_port),
            "CHEDDAR_UI_PORT": str(self.ui_port),
        }

    def compose(self, *args, files=(), check=True):
        cmd = ["docker", "compose", "-p", self.project]
        for f in files:
            cmd += ["-f", f]
        result = subprocess.run(
            [*cmd, *args], cwd=ROOT, env=self.env, capture_output=True, text=True,
            timeout=900, check=False)
        if check and result.returncode:
            raise AssertionError(f"{' '.join(cmd + list(args))} failed:\n{result.stdout}{result.stderr}")
        return result.stdout

    def up(self, files=()):
        self.compose("up", "-d", "--build", "--wait", files=files)

    def container_id(self, service):
        return self.compose("ps", "-q", service).strip()

    def get(self, port, path):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5) as r:
                return r.status, r.read().decode(), r.headers
        except urllib.error.HTTPError as exc:
            with exc:
                return exc.code, exc.read().decode(), exc.headers

    def wait_for(self, port, path, predicate, timeout=60):
        deadline = time.monotonic() + timeout
        last = None
        while time.monotonic() < deadline:
            try:
                last = self.get(port, path)
                if predicate(*last):
                    return last
            except OSError:
                pass
            time.sleep(1)
        raise AssertionError(
            f"timed out waiting for {path} on port {port}; last: {last}\n{self.diagnostics()}")

    def hmr_updates(self, path):
        """How many times the Vite dev server has logged an HMR update for ``path``."""
        return self.compose("logs", "--no-color", "ui", check=False).count(f"hmr update {path}")

    def wait_for_hmr_updates(self, path, count, timeout=60):
        """Wait until Vite's watcher has seen ``count`` changes to ``path`` (not just served the file)."""
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self.hmr_updates(path) >= count:
                return
            time.sleep(1)
        raise AssertionError(
            f"timed out waiting for {count} HMR updates of {path}; saw {self.hmr_updates(path)}\n"
            f"{self.diagnostics(('ui', PROBE_UI_FILE))}")

    def diagnostics(self, *probes):
        """Container logs plus optional ``(service, shell command)`` probes, for failure messages.

        CI gives no other view into the containers, so a timed-out wait reports them.
        """
        sections = [("compose ps", self.compose("ps", "-a", check=False)),
                    ("compose logs --tail 200", self.compose(
                        "logs", "--no-color", "--tail", "200", check=False))]
        for service, command in probes:
            sections.append((f"{service}: {command}", self.compose(
                "exec", "-T", service, "sh", "-c", f"{command} 2>&1", check=False)))
        return "\n".join(f"--- {title} ---\n{body}" for title, body in sections)


@pytest.fixture(scope="module", autouse=True)
def docker_available():
    if shutil.which("docker") is None or subprocess.run(
            ["docker", "compose", "version"], capture_output=True, check=False).returncode:
        pytest.skip("docker compose is not available")


@pytest.fixture(scope="module")
def stack():
    env_file = ROOT / ".env"
    created_env = not env_file.exists()
    if created_env:
        env_file.write_text(DUMMY_ENV)
    stack = Stack()
    try:
        yield stack
    finally:
        stack.compose("down", "-v", "--remove-orphans", check=False)
        if created_env:
            env_file.unlink()


@pytest.fixture(scope="module")
def prod_stack(stack):
    stack.up(files=["docker-compose.yml"])
    stack.wait_for(stack.api_port, "/health", lambda status, *_: status == 200)
    return stack


@pytest.fixture(scope="module")
def dev_stack(prod_stack):
    """The production-like stack switched to the dev override with `up -d --build`."""
    stack = prod_stack
    stack.before = {s: stack.container_id(s) for s in ("api", "ui")}
    stack.compose(
        "exec", "-T", "api", "sh", "-c", "echo kept > /data/integration-marker",
        files=["docker-compose.yml"])
    stack.up()
    stack.wait_for(stack.api_port, "/health", lambda status, *_: status == 200)
    stack.wait_for(stack.ui_port, "/src/App.tsx", lambda status, *_: status == 200)
    return stack


SEED_TRANSACTION = (
    "import sqlite3; conn = sqlite3.connect('/data/cheddar.db'); "
    "conn.execute(\"INSERT OR IGNORE INTO transactions (source_email_id, original_merchant, "
    "original_amount, original_account_name, transaction_timestamp) VALUES "
    "('integration-seed', 'Persistence Cafe', '4.20', 'Checking', '2026-01-02T03:04:05')\"); "
    "conn.commit()")


def merchants(stack):
    status, body, _ = stack.get(stack.api_port, "/transactions")
    assert status == 200
    return [t["merchant"] for t in json.loads(body)["transactions"]]


def seed_transaction(stack):
    """Insert a row as the container's own (non-root) user, once the API made the schema."""
    merchants(stack)  # the API creates the database file and tables on first use
    stack.compose("exec", "-T", "api", "python", "-c", SEED_TRANSACTION,
                  files=["docker-compose.yml"])
    assert "Persistence Cafe" in merchants(stack)


def inspect(container, fmt):
    return subprocess.run(
        ["docker", "inspect", "-f", fmt, container],
        capture_output=True, text=True, check=True).stdout.strip()


@contextlib.contextmanager
def modified(path, suffix):
    """Append to a repo file for the duration of the block, then restore it exactly."""
    original = path.read_bytes()
    path.write_bytes(original + suffix.encode())
    try:
        yield
    finally:
        path.write_bytes(original)


# --- production-like configuration (docker-compose.yml alone) -------------------


def test_production_like_serves_static_ui(prod_stack):
    status, body, headers = prod_stack.get(prod_stack.ui_port, "/")
    assert status == 200
    assert "nginx" in headers["Server"]
    assert "/assets/" in body
    assert prod_stack.get(prod_stack.ui_port, "/src/App.tsx")[0] == 404


def test_production_like_api_has_no_reloader_or_source_mount(prod_stack):
    cmdline = prod_stack.compose(
        "exec", "-T", "api", "cat", "/proc/1/cmdline", files=["docker-compose.yml"])
    assert "uvicorn" in cmdline
    assert "--reload" not in cmdline
    mounts = prod_stack.compose(
        "exec", "-T", "api", "cat", "/proc/mounts", files=["docker-compose.yml"])
    assert "/app/api" not in mounts


def test_production_like_api_becomes_healthy_and_ui_waits_for_it(prod_stack):
    assert inspect(prod_stack.container_id("api"), "{{.State.Health.Status}}") == "healthy"
    config = json.loads(prod_stack.compose("config", "--format", "json", files=["docker-compose.yml"]))
    assert config["services"]["ui"]["depends_on"]["api"]["condition"] == "service_healthy"


def test_production_like_database_is_created_and_writable_by_non_root_user(prod_stack):
    exec_api = lambda *cmd: prod_stack.compose(
        "exec", "-T", "api", *cmd, files=["docker-compose.yml"])
    assert exec_api("id", "-u").strip() != "0"
    seed_transaction(prod_stack)
    assert exec_api("test", "-f", "/data/cheddar.db") == ""
    assert exec_api("stat", "-c", "%U", "/data/cheddar.db").strip() == "cheddar"


def test_production_like_data_survives_restart_and_recreate(prod_stack):
    assert "Persistence Cafe" in merchants(prod_stack)
    prod_stack.compose("restart", "api", files=["docker-compose.yml"])
    prod_stack.wait_for(prod_stack.api_port, "/health", lambda status, *_: status == 200)
    assert "Persistence Cafe" in merchants(prod_stack)
    # `down` without -v removes the containers but keeps the named volume.
    prod_stack.compose("down", files=["docker-compose.yml"])
    prod_stack.up(files=["docker-compose.yml"])
    prod_stack.wait_for(prod_stack.api_port, "/health", lambda status, *_: status == 200)
    assert "Persistence Cafe" in merchants(prod_stack)


def test_production_like_api_restarts_after_crash_and_keeps_data(prod_stack):
    container = prod_stack.container_id("api")
    started = inspect(container, "{{.State.StartedAt}}")
    # `docker kill` counts as a manual stop, which the restart policy ignores; ending the
    # server process from inside is what a crash looks like to Docker.
    prod_stack.compose("exec", "-T", "api", "python", "-c",
        "import os, signal; os.kill(1, signal.SIGTERM)", files=["docker-compose.yml"])
    deadline = time.monotonic() + 60
    while inspect(container, "{{.State.StartedAt}}") == started:
        assert time.monotonic() < deadline, "API container was not restarted after being killed"
        time.sleep(1)
    prod_stack.wait_for(prod_stack.api_port, "/health", lambda status, *_: status == 200)
    assert prod_stack.container_id("api") == container
    assert "Persistence Cafe" in merchants(prod_stack)


# --- switching a running stack to the dev override ------------------------------


def test_switch_recreates_containers_and_keeps_volume(dev_stack):
    after = {s: dev_stack.container_id(s) for s in ("api", "ui")}
    assert after["api"] != dev_stack.before["api"]
    assert after["ui"] != dev_stack.before["ui"]
    marker = dev_stack.compose("exec", "-T", "api", "cat", "/data/integration-marker")
    assert marker.strip() == "kept"


def test_dev_mode_keeps_ports_on_loopback(dev_stack):
    api = dev_stack.compose("port", "api", "8000").strip()
    ui = dev_stack.compose("port", "ui", "5173").strip()
    assert api == f"127.0.0.1:{dev_stack.api_port}"
    assert ui == f"127.0.0.1:{dev_stack.ui_port}"


# --- hot reload in dev mode -----------------------------------------------------


def test_api_change_is_picked_up_without_rebuild(dev_stack):
    assert dev_stack.get(dev_stack.api_port, "/_hot_reload_probe")[0] == 404
    with modified(ROOT / "api" / "main.py", PROBE_ROUTE):
        _status, body, _ = dev_stack.wait_for(
            dev_stack.api_port, "/_hot_reload_probe", lambda status, *_: status == 200)
        assert '"probe":"ok"' in body.replace(" ", "")
    dev_stack.wait_for(
        dev_stack.api_port, "/_hot_reload_probe", lambda status, *_: status == 404)


def test_ui_change_is_picked_up_without_rebuild(dev_stack):
    path = "/src/App.tsx"
    assert UI_MARKER not in dev_stack.get(dev_stack.ui_port, path)[1]
    updates = dev_stack.hmr_updates(path)
    with modified(ROOT / "ui" / "src" / "App.tsx", f"\nexport const hotReloadMarker = '{UI_MARKER}'\n"):
        dev_stack.wait_for(
            dev_stack.ui_port, path, lambda _status, body, _h: UI_MARKER in body)
        # Vite re-reads a file it has no cached transform for, so the marker alone does not show
        # that its watcher noticed. Restoring before it has can leave a stale module served
        # forever, because the two writes can merge into one event (seen on Linux CI runners).
        dev_stack.wait_for_hmr_updates(path, updates + 1)
    # The restore can be merged into the previous change event, or dropped, by the bind-mount
    # watcher, so counting a second HMR log line is unreliable. What matters is that the served
    # module stops containing the marker; rewrite the (already restored) file now and then to
    # nudge the watcher until it does.
    app = ROOT / "ui" / "src" / "App.tsx"
    deadline = time.monotonic() + 60
    while True:
        _status, body, _headers = dev_stack.get(dev_stack.ui_port, path)
        if UI_MARKER not in body:
            break
        if time.monotonic() > deadline:
            raise AssertionError(f"{path} still served the marker after restore\n{dev_stack.diagnostics()}")
        app.write_bytes(app.read_bytes())
        time.sleep(5)
