#!/usr/bin/env bash
# Builds the image from the checked-out commit and makes it the one the service runs next.
set -euo pipefail
cd "$(dirname "$0")/.."

image=localhost/ampscz-db-webui
tag=$(git rev-parse --short HEAD)
if [ -n "$(git status --porcelain)" ]; then
  echo "There are uncommitted changes, so the image would not match commit $tag." >&2
  exit 1
fi

podman build -t "$image:$tag" .
podman tag "$image:$tag" "$image:current"
echo "Built $image:$tag. To run it: systemctl restart ampscz-db-webui"
