#!/usr/bin/env bash
# Shared pnpm invocation for repo shell scripts: uses pnpm on PATH when installed, else corepack pnpm.
pnpm_cmd() {
  if command -v pnpm > /dev/null 2>&1; then
    pnpm "$@"
  else
    corepack pnpm "$@"
  fi
}
