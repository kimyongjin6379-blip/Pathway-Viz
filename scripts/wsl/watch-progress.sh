#!/usr/bin/env bash
# Single-screen live progress dashboard. Run via: wsl watch -n 5 bash /mnt/d/folder1/pathway-viz/scripts/wsl/watch-progress.sh
set -u

PROJECT=/mnt/d/folder1/pathway-viz
LOG=$PROJECT/data/.logs/annotate-all.log
KO_DIR=$PROJECT/data/ko

# Find currently-running strain
current=$(pgrep -af "annotate-strain.sh GCF_" 2>/dev/null | grep -oE 'GCF_[0-9]+\.[0-9]+' | head -1)

# How many strains in our 8 KofamScan set are done?
TARGETS=(GCF_014131735.1 GCF_000143745.1 GCF_000159495.1 GCF_054131685.1 GCF_009885055.1 GCF_029023865.1 GCF_003697165.2 GCF_000982435.1)
done_count=0
for g in "${TARGETS[@]}"; do
  [ -s "$KO_DIR/$g.kos.txt" ] && done_count=$((done_count + 1))
done

echo "=== KofamScan batch ===  $(date +%H:%M:%S)"
echo "Strains: $done_count / 8 done"
echo

if [ -n "$current" ]; then
  hmm_dir=$PROJECT/data/.annotate/$current/kofam_tmp/tabular
  hmm_done=$(ls "$hmm_dir" 2>/dev/null | wc -l)
  total=27638
  pct=$((hmm_done * 100 / total))
  bar_len=$((pct / 2))
  bar=""
  for ((i = 0; i < bar_len; i++)); do bar+="#"; done
  for ((i = bar_len; i < 50; i++)); do bar+="-"; done
  echo "Current strain: $current"
  echo "HMM progress:   $hmm_done / $total ($pct%)"
  echo "[$bar]"
else
  echo "(no strain in progress — batch may have finished)"
fi

echo
echo "=== Last 8 log lines ==="
tail -8 "$LOG"
