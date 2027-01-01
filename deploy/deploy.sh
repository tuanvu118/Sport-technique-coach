#!/usr/bin/env bash
# Installed by hand on the server as /opt/sportcoach/deploy.sh; the GitHub Actions key can run only this.
# Reads the web/ folder as tar.gz on stdin, builds and starts it, and goes back if the site does not answer.
set -euo pipefail
cd /opt/sportcoach
exec 9>deploy.lock
flock -w 300 9

next=$(mktemp -d next.XXXXXX)
trap 'rm -rf "$next"' EXIT
tar -xzf - -C "$next"

site=$(sed -n 's/^SITE_ADDRESS=\([^, ]*\).*/\1/p' .env)
compose() { local dir=$1; shift; docker compose -p sportcoach --env-file .env -f "$dir/compose.yaml" "$@"; }
healthy() {
  for _ in $(seq 15); do
    sleep 2
    curl -fsS --fail-early -m 5 -o /dev/null --resolve "$site:443:127.0.0.1" \
      "https://$site/" "https://$site/models/pose_landmarker_full.task" -o /dev/null && return 0
  done
  return 1
}

docker tag sportcoach-web:latest sportcoach-web:previous
compose "$next" build --quiet
if compose "$next" up -d --no-build && healthy; then
  rm -rf app
  mv "$next" app
  docker image prune -f > /dev/null
  docker builder prune -f --filter until=72h > /dev/null
  echo "Deployed to https://$site"
else
  echo "The new version does not answer; going back to the previous one." >&2
  compose "$next" logs --tail 20 web >&2 || true
  docker tag sportcoach-web:previous sportcoach-web:latest
  compose app up -d --no-build
  healthy && echo "The previous version is running again." >&2
  exit 1
fi
