#!/bin/zsh
set -euo pipefail
script_dir=${0:A:h}
source_png="$script_dir/Resources/AppIcon-2026.png"
output_icns=${1:?Usage: build-icon.sh OUTPUT.icns}
[[ -f "$source_png" ]] || { print -u2 'Slate 아이콘 원본이 없습니다.'; exit 1; }
dimension() { /usr/bin/sips -g "$1" "$source_png" | /usr/bin/awk -v key="$1:" '$1==key {print $2}'; }
width=$(dimension pixelWidth)
height=$(dimension pixelHeight)
[[ "$width" == "$height" && "$width" -ge 1024 && "$(dimension hasAlpha)" == yes ]] || { print -u2 '아이콘 원본은 1024px 이상의 정사각형 투명 PNG여야 합니다.'; exit 1; }
mkdir -p "$script_dir/.build"
icon_tmp=$(mktemp -d "$script_dir/.build/icon.XXXXXX")
iconset="$icon_tmp/Slate.iconset"
mkdir -p "$iconset"
for size in 16 32 128 256 512; do
  /usr/bin/sips -z "$size" "$size" "$source_png" --out "$iconset/icon_${size}x${size}.png" >/dev/null
  retina=$((size * 2))
  /usr/bin/sips -z "$retina" "$retina" "$source_png" --out "$iconset/icon_${size}x${size}@2x.png" >/dev/null
done
/usr/bin/iconutil -c icns "$iconset" -o "$output_icns"
print -r -- "Slate icon built: $output_icns"
