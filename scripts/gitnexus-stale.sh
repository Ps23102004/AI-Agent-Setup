#!/usr/bin/env bash
# gitnexus-stale.sh -- flag stale gitnexus-indexed repos (read-only).
# Parses `gitnexus list`, computes per-repo analysis age in days,
# flags entries older than $STALE_DAYS (default 14) as [stale].
# bash 3.2 compatible (macOS BSD date). Exit 0 normally, exit 2 if gitnexus is unavailable.

THRESHOLD="${STALE_DAYS:-14}"

if ! command -v gitnexus >/dev/null 2>&1; then
  printf 'gitnexus not on PATH; stop and ask the operator\n' >&2
  exit 2
fi

printf '== gitnexus-stale (%s, threshold: %sd) ==\n' \
  "$(date '+%Y-%m-%d %H:%M:%S')" "$THRESHOLD"

now_epoch=$(date '+%s')

pairs=$(gitnexus list 2>/dev/null | awk '
  /^  [^ ]/                    { id=$0; sub(/^  /, "", id); next }
  /^    Indexed: / && id != "" {
    dt=$0; sub(/^    Indexed: /, "", dt);
    print id "|" dt;
    id="";
  }
')

if [ -z "$pairs" ]; then
  printf '0 fresh, 0 stale (threshold: %sd)\n' "$THRESHOLD"
  exit 0
fi

rows=$(printf '%s\n' "$pairs" | while IFS='|' read -r id dt; do
  [ -n "$id" ] || continue
  epoch=$(date -jf '%m/%d/%Y, %I:%M:%S %p' "$dt" '+%s' 2>/dev/null) || epoch=""
  if [ -z "$epoch" ]; then
    printf '0\t[??]\t??\t%s\t%s\n' "$id" "$dt"
    continue
  fi
  age=$(( (now_epoch - epoch) / 86400 ))
  if [ "$age" -ge "$THRESHOLD" ]; then
    printf '%s\t[stale]\t%s\t%s\t%s\n' "$epoch" "$age" "$id" "$dt"
  else
    printf '%s\t[ok]\t%s\t%s\t%s\n' "$epoch" "$age" "$id" "$dt"
  fi
done)

sorted=$(printf '%s\n' "$rows" | sort -n -k1,1)

printf '%s\n' "$sorted" | while IFS=$'\t' read -r _e status age id dt; do
  [ -n "$id" ] || continue
  printf '  %-7s %4sd  %-40s (indexed %s)\n' "$status" "$age" "$id" "$dt"
done

fresh=$(printf '%s\n' "$sorted" | awk -F'\t' '$2 == "[ok]" { c++ } END { print c+0 }')
stale=$(printf '%s\n' "$sorted" | awk -F'\t' '$2 == "[stale]" { c++ } END { print c+0 }')
unknown=$(printf '%s\n' "$sorted" | awk -F'\t' '$2 == "[??]" { c++ } END { print c+0 }')

if [ "$unknown" -gt 0 ]; then
  printf '%s fresh, %s stale, %s unknown (threshold: %sd)\n' "$fresh" "$stale" "$unknown" "$THRESHOLD"
else
  printf '%s fresh, %s stale (threshold: %sd)\n' "$fresh" "$stale" "$THRESHOLD"
fi

exit 0
