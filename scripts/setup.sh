#!/usr/bin/env bash
# DoushaMediaWeb dependency setup (Linux / macOS).
# Ensures a Node.js version matching package.json "engines.node", then installs
# dependencies with the pnpm version pinned in "packageManager" (through corepack).
# If no suitable Node is on PATH, the official build from nodejs.org is downloaded,
# verified against SHASUMS256.txt and kept in a per-user tools folder (system Node is untouched).
# Usage: scripts/setup.sh [--skip-install]
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS_DIR="${DOUSHA_TOOLS_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/doushamedia/tools}"
SKIP_INSTALL=0
[[ "${1:-}" == "--skip-install" ]] && SKIP_INSTALL=1

RANGE="$(sed -n 's/.*"node": *"\([^"]*\)".*/\1/p' "$REPO_ROOT/package.json" | head -n1)"
MIN="$(sed -n 's/.*>= *\([0-9]*\.[0-9]*\.[0-9]*\).*/\1/p' <<<"$RANGE")"
[[ -n "$MIN" ]] || { echo "Unsupported engines.node range: $RANGE" >&2; exit 1; }
MAJOR="${MIN%%.*}"
MAX_MAJOR="$(sed -n 's/.*< *\([0-9]*\).*/\1/p' <<<"$RANGE")"
MAX_MAJOR="${MAX_MAJOR:-999}"

version_ok() {
  local v
  v="$("$1" -v 2>/dev/null)" || return 1
  v="${v#v}"
  local a b c x y z
  IFS=. read -r a b c <<<"$v"
  IFS=. read -r x y z <<<"$MIN"
  ((a < MAX_MAJOR)) || return 1
  ((a > x)) && return 0
  ((a < x)) && return 1
  ((b > y)) && return 0
  ((b < y)) && return 1
  ((c >= z))
}

if command -v node >/dev/null && version_ok node; then
  echo "Node $(node -v) satisfies $RANGE"
else
  case "$(uname -s)" in
    Linux) OS=linux ;;
    Darwin) OS=darwin ;;
    *) echo "Unsupported OS: $(uname -s)" >&2; exit 1 ;;
  esac
  case "$(uname -m)" in
    x86_64 | amd64) ARCH=x64 ;;
    aarch64 | arm64) ARCH=arm64 ;;
    *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
  esac
  BASE="https://nodejs.org/dist/latest-v${MAJOR}.x"
  echo "Node matching $RANGE not found, fetching latest v${MAJOR}.x (${OS}-${ARCH}) from nodejs.org"
  LINE="$(curl -fsSL "$BASE/SHASUMS256.txt" | grep -E "node-v[0-9.]+-${OS}-${ARCH}\.tar\.gz$" | head -n1)"
  [[ -n "$LINE" ]] || { echo "No ${OS}-${ARCH} tarball listed" >&2; exit 1; }
  HASH="${LINE%% *}"
  FILE="${LINE##* }"
  NODE_DIR="$TOOLS_DIR/${FILE%.tar.gz}"
  if [[ ! -x "$NODE_DIR/bin/node" ]]; then
    mkdir -p "$TOOLS_DIR"
    curl -fsSL "$BASE/$FILE" -o "$TOOLS_DIR/$FILE"
    if command -v sha256sum >/dev/null; then
      ACTUAL="$(sha256sum "$TOOLS_DIR/$FILE" | cut -d' ' -f1)"
    else
      ACTUAL="$(shasum -a 256 "$TOOLS_DIR/$FILE" | cut -d' ' -f1)"
    fi
    if [[ "$ACTUAL" != "$HASH" ]]; then
      rm -f "$TOOLS_DIR/$FILE"
      echo "Checksum mismatch for $FILE" >&2
      exit 1
    fi
    tar -xzf "$TOOLS_DIR/$FILE" -C "$TOOLS_DIR"
    rm -f "$TOOLS_DIR/$FILE"
  fi
  export PATH="$NODE_DIR/bin:$PATH"
  version_ok node || { echo "Downloaded Node does not satisfy $RANGE" >&2; exit 1; }
  echo "Using $(node -v) from $NODE_DIR (added to PATH for this script)."
  echo "To use it in your shell: export PATH=\"$NODE_DIR/bin:\$PATH\""
fi

# pnpm through corepack (bundled with Node 24); the version comes from "packageManager"
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
command -v corepack >/dev/null || { echo "corepack not found in this Node installation" >&2; exit 1; }
cd "$REPO_ROOT"
echo "pnpm $(corepack pnpm -v) (via corepack)"
if [[ "$SKIP_INSTALL" -eq 0 ]]; then
  corepack pnpm install
fi
echo "Done. Start the dev server with: corepack pnpm -C packages/frontend start"
