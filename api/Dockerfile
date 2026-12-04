FROM python:3.14-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1 \
    CHEDDAR_DB_PATH=/data/cheddar.db

WORKDIR /app

# Install dependencies first so this layer is cached across source changes.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY api ./api

RUN useradd --system --no-create-home cheddar \
    && mkdir /data \
    && chown cheddar /data
USER cheddar

EXPOSE 8000
CMD ["/app/.venv/bin/uvicorn", "main:app", "--app-dir", "api", "--host", "0.0.0.0", "--port", "8000"]
