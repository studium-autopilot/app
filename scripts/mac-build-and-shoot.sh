#!/usr/bin/env bash
# Kept for the habit: scripts/mac-sim-run.sh builds (scripts/mac-build-sim.sh) and shoots in one go, and takes the Mac lock only
# for the parts that need it. Usage: scripts/mac-build-and-shoot.sh [--clean] [mac-sim-run options]
exec "$(dirname "$0")/mac-sim-run.sh" "$@"
