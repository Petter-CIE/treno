#!/usr/bin/env bash
# Everything android-test.yml runs in the emulator.
set -euo pipefail
bash scripts/android-smoke.sh "$1"
python3 scripts/android-health.py
