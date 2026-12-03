#!/bin/bash
# Take one screenshot of the built prototype in headless Firefox, optionally after a few clicks.
#   tests/shot.sh <out.png> "<route>" "<query>" [width] [height]
#   route: overview | mbo/F03 | master | cascade | history | history/log | tools
#   query: noguide=1            open without the start screen
#          still=1              no animations (use for every still picture)
#          t=<steps>            steps separated by ";":  click:<css>  type:<css>=<text>  key:<css>=<key>  hover:<css>  reopen:body
#                               write # as %23 and a tab as %09. A step whose target is missing shows the red error bar.
#          mode=data  zoom=125  debug=1
# The page is copied to a temporary folder and opened with ?fresh=1, so it always starts from the sample data.
# A red bar across the bottom of the picture means an uncaught error.
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="${SRC:-$HERE/../Executive MBO Management System - Tweaked UI.html}"
OUT="$1"; ROUTE="${2:-overview}"; QUERY="${3:-noguide=1}"; W="${4:-1440}"; H="${5:-900}"
[ -z "$OUT" ] && { echo "usage: tests/shot.sh <out.png> <route> <query> [width] [height]"; exit 2; }
P="$(mktemp -d)"; cp "$SRC" "$P/proto.html"
timeout 60 firefox --headless --no-remote --profile "$P" --window-size="$W,$H" --screenshot "$OUT" "file://$P/proto.html?fresh=1&$QUERY#$ROUTE" >/dev/null 2>&1
rm -rf "$P"
[ -s "$OUT" ] || { echo "no screenshot written: $OUT"; exit 1; }
