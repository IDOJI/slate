#!/bin/zsh
set -euo pipefail

script_dir=${0:A:h}
slate_dir=${script_dir:h}
windows_dir="$slate_dir/windows"
release_dir="$script_dir/release"
app_dir="$release_dir/Slate.app"
build_tmp="$script_dir/.build/tmp"

command -v pnpm >/dev/null || { print -u2 "pnpm 11.19.0 이상이 필요합니다."; exit 1; }
command -v clang >/dev/null || { print -u2 "Xcode Command Line Tools의 clang이 필요합니다."; exit 1; }
mkdir -p "$build_tmp"
export TMPDIR="$build_tmp"

cd "$windows_dir"
pnpm install --frozen-lockfile --store-dir "$slate_dir/.pnpm-store"
pnpm test
pnpm run build

cd "$script_dir"
mkdir -p ".build/ModuleCache" "$release_dir"
CLANG_MODULE_CACHE_PATH="$script_dir/.build/ModuleCache" clang -fobjc-arc -fmodules -O2 -mmacosx-version-min=13.0 \
  -framework Cocoa -framework WebKit -framework Security -lsqlite3 \
  "native/SlateMac.m" -o ".build/Slate"
mkdir -p "$app_dir/Contents/MacOS" "$app_dir/Contents/Resources/web"
cp ".build/Slate" "$app_dir/Contents/MacOS/Slate"
cp "Resources/Info.plist" "$app_dir/Contents/Info.plist"
cp -R "$windows_dir/dist/." "$app_dir/Contents/Resources/web/"
codesign --force --deep --sign - "$app_dir"
"$app_dir/Contents/MacOS/Slate" --self-test
print "완료: $app_dir"
