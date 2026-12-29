#!/usr/bin/env bash
# Builds the image from the checked-out commit and makes it the one the service runs next.
# Its version is the commit's date and hash, like 2026.12.29-7916ce2. The app shows it in the sidebar.
set -euo pipefail
cd "$(dirname "$0")/.."

image=localhost/ampscz-db-webui
version=$(git log -1 --abbrev=7 --date=format:%Y.%m.%d --format=%cd-%h)
if [ -n "$(git status --porcelain)" ]; then
  echo "There are uncommitted changes, so the image would not match $version." >&2
  exit 1
fi

podman build --build-arg APP_VERSION="$version" -t "$image:$version" .
podman tag "$image:$version" "$image:current"
echo "Built $image:$version. To run it: systemctl restart ampscz-db-webui"
