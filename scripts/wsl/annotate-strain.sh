#!/usr/bin/env bash
# Annotate a single genome with prodigal + KofamScan.
#   in:  /mnt/d/folder1/pathway-viz/data/genomes/{GCF}.fna
#   out: /mnt/d/folder1/pathway-viz/data/ko/{GCF}.tsv     (KofamScan mapper output)
#        /mnt/d/folder1/pathway-viz/data/ko/{GCF}.kos.txt (one KO per line, sorted unique)
# Skips work whose .kos.txt already exists.
set -euo pipefail

GCF="${1:?usage: annotate-strain.sh GCF_xxxxxxxx.x}"

KOFAM_DIR="${KOFAM_DIR:-/mnt/d/folder1/kofam}"
SCAN_BIN="${KOFAM_DIR}/kofam_scan/exec_annotation"
CONFIG="${KOFAM_DIR}/kofam_scan/config.yml"

PROJECT="/mnt/d/folder1/pathway-viz"
GENOME="${PROJECT}/data/genomes/${GCF}.fna"
KO_DIR="${PROJECT}/data/ko"
WORK_DIR="${PROJECT}/data/.annotate/${GCF}"

mkdir -p "$KO_DIR" "$WORK_DIR"

FINAL_KOS="${KO_DIR}/${GCF}.kos.txt"
MAPPER_TSV="${KO_DIR}/${GCF}.tsv"

if [ -s "$FINAL_KOS" ]; then
  echo "[$GCF] already annotated ($(wc -l <"$FINAL_KOS") KOs) — skip"
  exit 0
fi

[ -x "$SCAN_BIN" ] || { echo "ERROR: KofamScan not installed.  run install-kofamscan.sh"; exit 1; }
[ -s "$GENOME" ] || { echo "ERROR: genome missing: $GENOME"; exit 1; }

PROTEINS="${WORK_DIR}/proteins.faa"
if [ ! -s "$PROTEINS" ]; then
  echo "[$GCF] prodigal ORF prediction..."
  prodigal -i "$GENOME" -a "$PROTEINS" -p single -q -o /dev/null
fi

echo "[$GCF] KofamScan (this may take 5-30 min)..."
"$SCAN_BIN" \
  -o "$MAPPER_TSV" \
  -f mapper \
  --config "$CONFIG" \
  --tmp-dir "${WORK_DIR}/kofam_tmp" \
  "$PROTEINS"

# mapper format: each line is "<query>\t<KO>" — extract column 2, dedupe.
awk -F'\t' 'NF>=2 && $2 ~ /^K[0-9]+$/ {print $2}' "$MAPPER_TSV" \
  | sort -u > "$FINAL_KOS"

echo "[$GCF] done — $(wc -l <"$FINAL_KOS") unique KOs → $FINAL_KOS"

# Clean prodigal tmp but keep proteins.faa for reproducibility
rm -rf "${WORK_DIR}/kofam_tmp"
