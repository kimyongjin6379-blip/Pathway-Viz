#!/usr/bin/env bash
# Install KofamScan + KOfam HMM profiles into /mnt/d/folder1/kofam (~4GB).
# Idempotent: skips any step whose output already exists.
set -euo pipefail

KOFAM_DIR="${KOFAM_DIR:-/mnt/d/folder1/kofam}"
PROFILE_DIR="${KOFAM_DIR}/profiles"
KO_LIST="${KOFAM_DIR}/ko_list"
SCAN_DIR="${KOFAM_DIR}/kofam_scan"
SCAN_BIN="${SCAN_DIR}/exec_annotation"
CONFIG="${SCAN_DIR}/config.yml"

KOFAM_RELEASE_URL="https://www.genome.jp/ftp/tools/kofam_scan/kofam_scan-1.3.0.tar.gz"
KO_LIST_URL="https://www.genome.jp/ftp/db/kofam/ko_list.gz"
PROFILES_URL="https://www.genome.jp/ftp/db/kofam/profiles.tar.gz"

mkdir -p "$KOFAM_DIR"

if ! command -v ruby >/dev/null 2>&1; then
  echo "ERROR: ruby is not installed. Run:  sudo apt install -y ruby" >&2
  exit 1
fi
for t in hmmsearch parallel wget tar gunzip; do
  command -v "$t" >/dev/null 2>&1 || { echo "ERROR: missing $t"; exit 1; }
done

if [ ! -x "$SCAN_BIN" ]; then
  echo "[1/3] Downloading KofamScan..."
  cd "$KOFAM_DIR"
  wget -q --show-progress "$KOFAM_RELEASE_URL" -O kofam_scan.tar.gz
  tar xzf kofam_scan.tar.gz
  rm kofam_scan.tar.gz
  rm -rf "$SCAN_DIR"
  mv kofam_scan-* "$SCAN_DIR"
  chmod +x "$SCAN_BIN"
else
  echo "[1/3] KofamScan already installed: $SCAN_BIN"
fi

if [ ! -f "$KO_LIST" ]; then
  echo "[2/3] Downloading ko_list (~3MB)..."
  cd "$KOFAM_DIR"
  wget -q --show-progress "$KO_LIST_URL" -O ko_list.gz
  gunzip -f ko_list.gz
else
  echo "[2/3] ko_list already present"
fi

if [ ! -d "$PROFILE_DIR" ] || [ -z "$(ls -A "$PROFILE_DIR" 2>/dev/null)" ]; then
  echo "[3/3] Downloading KOfam HMM profiles (~4GB, this takes a while)..."
  cd "$KOFAM_DIR"
  wget -c --show-progress "$PROFILES_URL" -O profiles.tar.gz
  echo "Extracting profiles..."
  tar xzf profiles.tar.gz
  rm profiles.tar.gz
else
  echo "[3/3] HMM profiles already present"
fi

cat > "$CONFIG" <<EOF
profile: ${PROFILE_DIR}
ko_list: ${KO_LIST}
cpu: $(nproc)
hmmer_path: $(dirname "$(command -v hmmsearch)")
parallel: $(command -v parallel)
EOF

echo
echo "=== KofamScan setup complete ==="
echo "Binary:   $SCAN_BIN"
echo "Config:   $CONFIG"
echo "Profiles: $PROFILE_DIR"
echo "Test:     $SCAN_BIN --help | head -5"
