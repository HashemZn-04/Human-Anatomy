#!/bin/sh
# usage: report.sh "<query string>"  → prints the app's JSON report (?report=1 is added)
P="${TMP:-/tmp}/anatomy-chrome-r$$"
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --user-data-dir="$P" --use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist --allow-file-access-from-files --window-size=1400,900 --virtual-time-budget=${2:-40000} --dump-dom "file:///C:/Users/hashe/OneDrive/Documents/Personal%20Projects/Human%20Anatomy/index.html?report=1&$1" 2>/dev/null | python -c "
import sys,re,html
s=sys.stdin.read()
m=re.search(r'<pre id=\"report\">(.*?)</pre>',s,re.S)
print(html.unescape(m.group(1)) if m else 'NO REPORT. tail of DOM:\n'+s[-1500:])"
rm -rf "$P"
