#!/usr/bin/env bash
# Stops and removes the Prelegal container.
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/_docker.sh"
prelegal_stop
