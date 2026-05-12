#!/usr/bin/env bash
# Audit which annotation tools are present in WSL.
set -u

TOOLS=(wget curl tar gunzip hmmsearch prodigal ruby parallel datasets unzip make gcc python3)

echo "=== distro ==="
lsb_release -a 2>/dev/null | head -4

echo "=== tool check ==="
for t in "${TOOLS[@]}"; do
  if command -v "$t" >/dev/null 2>&1; then
    printf "OK   %-12s %s\n" "$t" "$(command -v "$t")"
  else
    printf "MISS %-12s\n" "$t"
  fi
done

echo "=== disk free on /mnt/d ==="
df -h /mnt/d | tail -2
