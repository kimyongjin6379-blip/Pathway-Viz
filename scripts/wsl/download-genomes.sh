#!/usr/bin/env bash
# Download genome FASTA for every GCF in pathway-viz/public/strains_data.json
# into /mnt/d/folder1/pathway-viz/data/genomes/{GCF}.fna using NCBI datasets CLI.
# Idempotent: skips GCFs whose .fna already exists and is non-empty.
set -euo pipefail

PROJECT="/mnt/d/folder1/pathway-viz"
STRAINS_JSON="${PROJECT}/public/strains_data.json"
OUT_DIR="${PROJECT}/data/genomes"
TMP_BASE="${PROJECT}/data/.dl_tmp"

mkdir -p "$OUT_DIR" "$TMP_BASE"

command -v datasets >/dev/null 2>&1 || { echo "ERROR: NCBI datasets CLI not found"; exit 1; }
command -v jq >/dev/null 2>&1 || { echo "ERROR: jq not installed.  sudo apt install -y jq"; exit 1; }
command -v unzip >/dev/null 2>&1 || { echo "ERROR: unzip not installed"; exit 1; }

mapfile -t GCFS < <(jq -r '.strains[].gcf' "$STRAINS_JSON")
TOTAL=${#GCFS[@]}
echo "GCFs to ensure: $TOTAL"

OK=0; SKIP=0; FAIL=0
for i in "${!GCFS[@]}"; do
  gcf="${GCFS[$i]}"
  out="${OUT_DIR}/${gcf}.fna"
  printf "[%2d/%d] %s ... " "$((i+1))" "$TOTAL" "$gcf"

  if [ -s "$out" ]; then
    echo "SKIP (exists)"
    SKIP=$((SKIP+1)); continue
  fi

  tmp="${TMP_BASE}/${gcf}"
  rm -rf "$tmp"; mkdir -p "$tmp"
  zip="${tmp}/${gcf}.zip"

  if datasets download genome accession "$gcf" --include genome --filename "$zip" >/dev/null 2>"${tmp}/err.log"; then
    unzip -q -o "$zip" -d "$tmp"
    src=$(find "$tmp" -name '*_genomic.fna' -not -name 'cds_*' -not -name 'rna_*' | head -1)
    if [ -n "$src" ]; then
      cp "$src" "$out"
      echo "OK  ($(du -h "$out" | cut -f1))"
      OK=$((OK+1))
    else
      echo "FAIL (no .fna in archive)"
      FAIL=$((FAIL+1))
    fi
  else
    echo "FAIL (datasets error: $(tail -1 "${tmp}/err.log"))"
    FAIL=$((FAIL+1))
  fi
  rm -rf "$tmp"
done

rmdir "$TMP_BASE" 2>/dev/null || true

echo
echo "=== Genome download summary ==="
echo "OK:   $OK"
echo "SKIP: $SKIP"
echo "FAIL: $FAIL"
[ "$FAIL" -eq 0 ]
