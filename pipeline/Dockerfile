# kb pipeline — LOCAL DEVELOPMENT / DEMO image.
#
# This is a BATCH tool, not a server: it's invoked per job with
# `docker compose run --rm pipeline kb ...` (see docker-compose.yml, which
# puts this service behind a profile so `docker compose up` never starts it).
#
# uv base image ships `uv` preinstalled on top of a pinned CPython, matching
# pyproject.toml's `requires-python = ">=3.12,<3.13"`.
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

# The venv lives OUTSIDE /app on purpose. docker-compose.yml bind-mounts
# ./pipeline over /app so host edits take effect without a rebuild, and a
# bind mount shadows whatever's underneath it — including the developer's
# own host-built pipeline/.venv (built for macOS/arm64, useless and actively
# broken inside a Linux container). Pointing uv at /opt/venv keeps the
# container's Linux venv out of the mount's way entirely.
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_LINK_MODE=copy \
    PATH="/opt/venv/bin:${PATH}"

# WORKDIR doubles as the runtime cwd. kb/config.py's Settings load
# `env_file=".env"`, resolved relative to the process's current directory —
# it MUST be the directory the compose bind mount lands `.env` in (see
# gotcha in the compose file), i.e. this one.
WORKDIR /app

# Install dependencies first so this layer is cached across source edits.
# uv.lock is tracked, so --frozen gives a reproducible install matching it.
COPY pyproject.toml uv.lock ./
COPY src ./src
COPY fixtures ./fixtures
RUN uv sync --frozen --no-dev

# Copy the rest for the initial image (overwritten by the bind mount at
# runtime, but keeps `docker build` alone produce a runnable image, e.g. for
# CI that doesn't mount source).
COPY . .

# No CMD default beyond `--help`: this service is always invoked with an
# explicit command, e.g. `docker compose run --rm pipeline kb seed`.
CMD ["kb", "--help"]
