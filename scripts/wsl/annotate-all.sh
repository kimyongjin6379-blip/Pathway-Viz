#!/usr/bin/env bash
# Iterate every GCF in strains_data.json and call annotate-strain.sh.
# Per-strain failures are logged but don't abort the batch.
set -u

PROJECT="/mnt/d/folder1/pathway-viz"
STRAINS_JSON="${PROJECT}/public/strains_data.json"
LOG_DIR="${PROJECT}/data/.logs"
mkdir -p "$LOG_DIR"

mapfile -t GCFS < <(jq -r '.strains[].gcf' "$STRAINS_JSON")
TOTAL=${#GCFS[@]}
START_TS=$(date +%s)

OK=0; FAIL=0
for i in "${!GCFS[@]}"; do
  gcf="${GCFS[$i]}"
  ts=$(date +%H:%M:%S)
  echo "===== [$((i+1))/$TOTAL] $gcf  ($ts) ====="
  log="${LOG_DIR}/${gcf}.log"
  if bash "${PROJECT}/scripts/wsl/annotate-strain.sh" "$gcf" 2>&1 | tee "$log"; then
    OK=$((OK+1))
  else
    FAIL=$((FAIL+1))
    echo "[$gcf] FAILED — see $log"
  fi
done

END_TS=$(date +%s)
echo
echo "=== Annotation batch done ==="
echo "OK:   $OK / $TOTAL"
echo "FAIL: $FAIL"
echo "Elapsed: $(( (END_TS-START_TS)/60 )) min"
