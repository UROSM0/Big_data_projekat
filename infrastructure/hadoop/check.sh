#!/usr/bin/env bash
set -euo pipefail

file=/checks/phase2/probe.csv
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
printf 'timestamp,building_a,building_b\n2016-01-01 00:00:00,0,2.5\n' > "$tmp"

timeout 90 hdfs dfsadmin -safemode wait
for attempt in {1..15}; do
  report=$(hdfs dfsadmin -report -live)
  if grep -q 'Live datanodes (3)' <<< "$report"; then break; fi
  sleep 2
done
grep -E 'Live datanodes|Hostname:' <<< "$report"
grep -q 'Live datanodes (3)' <<< "$report" || exit 1

case "${1:-write}" in
  write)
    hdfs dfs -mkdir -p /checks/phase2
    hdfs dfs -put -f "$tmp" "$file"
    timeout 60 hdfs dfs -setrep -w 3 "$file"
    ;;
  verify) ;;
  *) exit 2 ;;
esac

expected=$(sha256sum "$tmp" | cut -d' ' -f1)
actual=$(hdfs dfs -cat "$file" | tee /dev/stderr | sha256sum | cut -d' ' -f1)
echo "SHA-256 (lokalno): $expected"
echo "SHA-256 (HDFS):    $actual"
[[ "$expected" == "$actual" ]]
hdfs dfs -du "$file"
blocks=$(hdfs fsck "$file" -files -blocks -locations)
echo "$blocks"
grep -q 'Live_repl=3' <<< "$blocks"
echo "OK: sadrzaj je identican i blok ima tri zive replike."
