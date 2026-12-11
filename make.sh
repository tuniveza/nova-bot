#!/usr/bin/env bash
# Cloudflare Worker. Local only — never deploys (use `npm run deploy` yourself for that).
# ./make.sh          wrangler dev (local)
# ./make.sh build    install deps if needed + bundle-check every import with esbuild
# ./make.sh test     run the test suite
set -e
cd "$(dirname "$0")"
. "$HOME/an/st/tools/env.sh"
. "$AN_TOOLS/js/lib.sh"
main="$(grep -oE '"?main"?[[:space:]]*[:=][[:space:]]*"[^"]+"' wrangler.* | head -1 | sed -E 's/.*"([^"]+)"$/\1/')"
case "${1:-}" in
  build) js_deps
         out="$(mktemp -d)"; trap 'rm -rf "$out"' EXIT
         js_x esbuild "$main" --bundle --format=esm --platform=browser --conditions=workerd,worker,browser \
           '--external:cloudflare:*' '--external:node:*' --outfile="$out/index.js" --log-level=warning
         echo "[build] bundle ok: $main" ;;
  test)  shift; js_deps; js_run test "$@" ;;
  clean) rm -rf .wrangler/tmp dist; [ "${2:-}" = all ] && rm -rf node_modules; true ;;
  *)     js_deps; js_x wrangler dev "$@" ;;
esac
