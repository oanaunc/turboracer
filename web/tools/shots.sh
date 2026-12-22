#!/bin/bash
# tools/shots.sh SHEET SECONDS "query" "query" ... : captures in parallel, then one contact sheet.
out=$1; sec=$2; shift 2; i=0; f=()
for q in "$@"; do i=$((i+1)); f+=("captures/_$i.jpg"); (echo "$i $(node tools/shot.mjs captures/_$i.jpg "$q" $sec 1200 720)") & done; wait; node tools/sheet.mjs $out "${f[@]}"
