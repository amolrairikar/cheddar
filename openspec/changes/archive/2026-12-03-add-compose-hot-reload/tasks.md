## 1. Verify existing implementation against the spec

- [x] 1.1 Confirm `docker compose up -d --build` runs the API with `--reload` and the UI Vite dev server on the same loopback ports
- [x] 1.2 Confirm editing a file under `api/` reloads the API, and editing `ui/src` updates the served UI
- [x] 1.3 Confirm `docker compose -f docker-compose.yml up -d --build` serves the static nginx UI and runs the API without a mount or reloader
- [x] 1.4 Confirm the README "Hot reload (API and UI)" section matches the verified commands

## 2. Finalize the spec

- [x] 2.1 Run `openspec validate add-compose-hot-reload`, then sync the delta to `openspec/specs/container-deployment/spec.md`
