#!/usr/bin/env bash
# Builds the Prelegal image and starts it on http://localhost:8000
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/_docker.sh"
prelegal_start
