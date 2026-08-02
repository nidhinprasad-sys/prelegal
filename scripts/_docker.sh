#!/usr/bin/env bash
# Shared implementation for the macOS and Linux start/stop scripts, which differ
# only in filename — Docker takes the same commands on both.

IMAGE="prelegal"
CONTAINER="prelegal"

prelegal_start() {
  local port="${PORT:-8000}"
  local root
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

  docker build --tag "$IMAGE" "$root"

  # Replace any container left over from a previous run; the database is rebuilt
  # on every start, so nothing is lost by discarding it.
  docker rm --force "$CONTAINER" >/dev/null 2>&1 || true

  # OPENROUTER_API_KEY reaches the container from .env rather than being baked
  # into the image. Without it the app still runs: the AI chat reports itself as
  # unconfigured and the form keeps working. The branch is spelled out rather
  # than collected into an array because macOS still ships bash 3.2, where
  # expanding an empty array under `set -u` is an error.
  if [ -f "$root/.env" ]; then
    docker run --detach --name "$CONTAINER" --publish "${port}:8000" \
      --env-file "$root/.env" "$IMAGE"
  else
    echo "No .env found — starting without OPENROUTER_API_KEY, so the AI chat will be disabled."
    docker run --detach --name "$CONTAINER" --publish "${port}:8000" "$IMAGE"
  fi

  echo "Prelegal is starting on http://localhost:${port}"
  echo "Logs:  docker logs -f ${CONTAINER}"
}

prelegal_stop() {
  if docker rm --force "$CONTAINER" >/dev/null 2>&1; then
    echo "Prelegal stopped."
  else
    echo "Prelegal is not running."
  fi
}
