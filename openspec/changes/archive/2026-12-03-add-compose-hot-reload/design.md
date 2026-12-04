## Context

The override and UI `dev` stage already exist (see proposal.md). This change brings the spec in line with them. Compose merges `docker-compose.override.yml` into `docker-compose.yml` automatically unless `-f` names files explicitly.

## Goals / Non-Goals

**Goals:**
- Spec the default dev behavior and the explicit production-like path.

**Non-Goals:**
- Hot reload of dependency changes (`pyproject.toml`, `uv.lock`, `package.json`) — these still need `--build`.
- Making the production-like mode the default.

## Decisions

- **Dev mode is the default (override auto-loaded), production-like needs `-f docker-compose.yml`.** This is a local single-user tool, so the common case is development. Alternative: name the file `docker-compose.dev.yml` and require `-f`. Rejected to keep `docker compose up` short; the README documents the production-like command.
- **Delta modifies two requirements rather than adding exceptions inline.** "UI container image" and "Compose stack" remain true for the production-like configuration and now state that scope.
- **Host-file-watching reliability is not specified.** Some Docker setups don't forward file events, so the scenarios assume they do; polling is a possible follow-up if reload fails there.

## Risks / Trade-offs

- [Users get dev mode by accident when they want a production-like run] → README documents `-f docker-compose.yml`.
- [Bind mounts and file events behave differently across hosts] → Documented as a possible `usePolling` follow-up.
