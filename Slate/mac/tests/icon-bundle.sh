#!/bin/zsh
set -euo pipefail
app=${1:?Usage: icon-bundle.sh APP_PATH}
icon_name=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIconFile' "$app/Contents/Info.plist")
[[ "$icon_name" == Slate.icns && -s "$app/Contents/Resources/$icon_name" ]] || { print -u2 '앱 아이콘 연결이 누락됐습니다.'; exit 1; }
scratch=$(mktemp -d "${TMPDIR:-/private/tmp}/slate-icon-check.XXXXXX")
/usr/bin/iconutil -c iconset "$app/Contents/Resources/$icon_name" -o "$scratch/Slate.iconset"
for size in 16 32 128 256 512; do
  for suffix in '' '@2x'; do
    png="$scratch/Slate.iconset/icon_${size}x${size}${suffix}.png"
    expected=$size
    [[ -z "$suffix" ]] || expected=$((size * 2))
    [[ -f "$png" ]] || { print -u2 "아이콘 크기 누락: $png"; exit 1; }
    properties=$(/usr/bin/sips -g pixelWidth -g pixelHeight -g hasAlpha "$png")
    [[ "$properties" == *"pixelWidth: $expected"* && "$properties" == *"pixelHeight: $expected"* && "$properties" == *'hasAlpha: yes'* ]] || { print -u2 "아이콘 해상도/투명도 오류: $png"; exit 1; }
  done
done
print 'Slate icon bundle tests passed (10 standard/Retina representations, 16–1024px, alpha preserved)'
