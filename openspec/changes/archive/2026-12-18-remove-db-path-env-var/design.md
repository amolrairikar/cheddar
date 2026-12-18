## Context

`db.db_path()` reads `CHEDDAR_DB_PATH`, falling back to `./cheddar.db`. The Dockerfile and `docker-compose.yml` set it to `/data/cheddar.db`; the container's working directory is `/app`, which the runtime user cannot write to. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:** one fixed database name, with existing Docker data kept.

**Non-Goals:** moving or renaming existing database files, or changing the volume.

## Decisions

- **A constant `DB_PATH = "./cheddar.db"` replaces `db_path()`.**
- **The container's working directory becomes `/data`**, so the relative path lands on the volume. `uvicorn` then needs absolute `--app-dir` and `--reload-dir` values. Alternative: hardcode `/data/cheddar.db`, rejected because it only works inside the container. Alternative: branch on whether `/data` exists, rejected as implicit.
- **Tests patch `db.DB_PATH`** to a temporary file in place of setting the variable.

## Risks / Trade-offs

- [Someone relies on a custom path outside Compose] → It is silently ignored; the proposal marks this breaking, and they can move the file to `cheddar.db`.
- [A wrong working directory would write outside the volume] → The integration tests check `/data/cheddar.db`.
