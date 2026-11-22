#!/usr/bin/env bash
set -euo pipefail

GO2RTC_VERSION="v1.9.8"
TARGET_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../go2rtc" && pwd)"
TARGET_BIN="${TARGET_DIR}/go2rtc"

if [ -f "${TARGET_BIN}" ]; then
  echo "[get-go2rtc] Binary already exists at ${TARGET_BIN}"
  exit 0
fi

mkdir -p "${TARGET_DIR}"

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"

case "${ARCH}" in
  x86_64|amd64)
    GO_ARCH="amd64"
    ;;
  aarch64|arm64)
    GO_ARCH="arm64"
    ;;
  *)
    echo "Unsupported architecture: ${ARCH}" >&2
    exit 1
    ;;
esac

case "${OS}" in
  linux)
    BINARY_NAME="go2rtc_linux_${GO_ARCH}"
    ;;
  darwin)
    BINARY_NAME="go2rtc_mac_${GO_ARCH}"
    ;;
  *)
    echo "Unsupported OS: ${OS}" >&2
    exit 1
    ;;
esac

DOWNLOAD_URL="https://github.com/AlexxIT/go2rtc/releases/download/${GO2RTC_VERSION}/${BINARY_NAME}"

echo "[get-go2rtc] Downloading go2rtc ${GO2RTC_VERSION} (${BINARY_NAME}) to ${TARGET_BIN}..."
curl -fsSL -o "${TARGET_BIN}" "${DOWNLOAD_URL}"
chmod +x "${TARGET_BIN}"

echo "[get-go2rtc] Successfully installed ${TARGET_BIN}"
"${TARGET_BIN}" --version
