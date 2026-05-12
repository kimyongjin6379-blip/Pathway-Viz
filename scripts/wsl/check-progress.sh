#!/usr/bin/env bash
# Snapshot annotation throughput.
set -u

PROJECT=/mnt/d/folder1/pathway-viz
LOG=$PROJECT/data/.logs/annotate-all.log

echo "=== annotate-all.sh start time ==="
stat -c "%y" "$LOG" 2>/dev/null
echo
echo "=== now ==="
date
echo
echo "=== current strain proteins.faa created ==="
ls -la $PROJECT/data/.annotate/*/proteins.faa 2>/dev/null
echo
echo "=== HMMs done so far on current strain ==="
done=$(ls $PROJECT/data/.annotate/*/kofam_tmp/tabular/ 2>/dev/null | wc -l)
pct=$(( done * 100 / 27638 ))
echo "$done / 27638 ($pct%)"
echo
echo "=== completed strains (.kos.txt) ==="
ls $PROJECT/data/ko/*.kos.txt 2>/dev/null | wc -l
echo
echo "=== annotate-all log tail ==="
tail -8 "$LOG"
