#!/usr/bin/env python3
"""Entry point: python3 -I server.py <mirror root> [--cache DIR] [--index]. See ../README.md."""

import os
import sys

# `python3 -I` (recommended for the SSH forced command) leaves the script's folder off sys.path; add it explicitly.
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))

from studium_mcp.main import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
