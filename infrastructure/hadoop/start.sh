#!/usr/bin/env bash
set -euo pipefail

case "$1" in
  namenode)
    if [[ ! -e /data/name/current/VERSION ]]; then
      if [[ -n "$(ls -A /data)" ]]; then
        echo "Nedostaje VERSION na nepraznom volumenu. Formatiranje prekinuto." >&2
        exit 1
      fi
      hdfs namenode -format -nonInteractive
    fi
    ;;
  datanode) ;;
  *) exit 2 ;;
esac
exec hdfs "$1"
