#!/bin/sh
# usage: shot.sh <url> <out.png> [WxH] [budget_ms]
P="${TMP:-/tmp}/anatomy-chrome-$$"
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir="$P" --use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist --allow-file-access-from-files --hide-scrollbars --window-size=${3:-1500,900} --virtual-time-budget=${4:-20000} --screenshot="$2" "$1" 2>&1 | grep -v -E "external_registry|Missing value" | tail -3
rm -rf "$P"
