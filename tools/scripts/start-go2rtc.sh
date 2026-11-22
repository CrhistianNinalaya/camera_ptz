#!/usr/bin/env bash
set -e

export CAMERA_IP="${CAMERA_IP:-192.168.1.77}"
export CAMERA_USER="${CAMERA_USER:-admin}"
export CAMERA_RTSP_PASS="${CAMERA_RTSP_PASS:-123456}"
export CAMERA_RTSP_PORT="${CAMERA_RTSP_PORT:-554}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
BIN_PATH="$REPO_ROOT/tools/go2rtc/go2rtc"
CONFIG_PATH="$REPO_ROOT/tools/go2rtc/go2rtc.yaml"

if [ ! -f "$BIN_PATH" ]; then
  bash "$REPO_ROOT/tools/scripts/get-go2rtc.sh"
fi

exec "$BIN_PATH" -c "$CONFIG_PATH"
