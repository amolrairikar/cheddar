from email_parser.loading import ImapConfig


def mailbox(env):
    return ImapConfig.for_mailbox("a@b.c", "s3cret", "p", "done", "broken", env=env)


def test_default_host_and_port():
    cfg = mailbox({})
    assert (cfg.host, cfg.port) == ("imap.gmail.com", 993)
    assert (cfg.user, cfg.folder, cfg.processed_folder, cfg.failed_folder) == (
        "a@b.c", "p", "done", "broken")


def test_host_comes_from_the_environment(monkeypatch):
    monkeypatch.setenv("CHEDDAR_IMAP_HOST", "mail.example.com")
    monkeypatch.setenv("CHEDDAR_IMAP_FOLDER", "INBOX")  # no longer read
    cfg = ImapConfig.for_mailbox("a@b.c", "s3cret", "p", "done", "broken")
    assert (cfg.host, cfg.folder) == ("mail.example.com", "p")


def test_password_not_in_repr():
    assert "s3cret" not in repr(mailbox({}))
