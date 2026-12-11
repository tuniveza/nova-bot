#!/usr/bin/env bash
# wrangler dev already reloads on save
exec "$(dirname "$0")/make.sh" "$@"
