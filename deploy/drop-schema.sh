#!/usr/bin/env bash
# Drops the schema webui, with all flags and notes. Shows what is in it and asks first.
# Runs in the app's image, which has Node and the Postgres client, with the app's own settings.
set -euo pipefail
cd "$(dirname "$0")/.."

state=$(systemctl is-active ampscz-db-webui || true)
if [ "$state" != inactive ] && [ "$state" != failed ]; then
  echo "The app is running ($state). Stop it first: systemctl stop ampscz-db-webui" >&2
  exit 1
fi

exec podman run --rm -it --pull=never \
  --env-file /etc/ampscz-db-webui/env \
  -v "$PWD/scripts/drop-schema.mjs:/app/drop-schema.mjs:ro,Z" \
  localhost/ampscz-db-webui:current node drop-schema.mjs webui
