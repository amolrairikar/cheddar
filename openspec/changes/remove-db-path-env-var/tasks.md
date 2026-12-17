## 1. Code and tests

- [x] 1.1 Replace `DEFAULT_DB_PATH` and `db_path()` in `api/db.py` with `DB_PATH = "./cheddar.db"` and use it in `api/main.py` and `api/routers/`; verify `git grep -n "db_path()" api` finds nothing
- [x] 1.2 Update `tests/db/test_db.py` and `tests/api/test_main.py` to use `db.DB_PATH`; verify `uv run pytest` passes

## 2. Docker and docs

- [x] 2.1 Remove the variable from `api/Dockerfile` and `docker-compose.yml`, set `WORKDIR /data`, and make `--app-dir` and `--reload-dir` absolute in the Dockerfile and override; verify `docker compose config` shows no `CHEDDAR_DB_PATH` from the Compose files
- [x] 2.2 Remove the `CHEDDAR_DB_PATH` row from `README.md`; verify `git grep CHEDDAR_DB_PATH -- README.md api docker-compose*.yml` finds nothing

## 3. Integration

- [x] 3.1 Run `uv run pytest tests/integration` with Docker running; verify hot reload, persistence and `/data/cheddar.db` ownership pass
