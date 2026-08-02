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

  docker run --detach --name "$CONTAINER" --publish "${port}:8000" "$IMAGE"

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
