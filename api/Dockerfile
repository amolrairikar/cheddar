FROM python:3.14-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install dependencies first so this layer is cached across source changes.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY api ./api

RUN useradd --system --no-create-home cheddar \
    && mkdir /data \
    && chown cheddar /data
USER cheddar
# The API creates cheddar.db in its working directory, which is the data volume.
WORKDIR /data

EXPOSE 8000
CMD ["/app/.venv/bin/uvicorn", "main:app", "--app-dir", "/app/api", "--host", "0.0.0.0", "--port", "8000"]
