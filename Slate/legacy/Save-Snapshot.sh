#!/bin/zsh
set -euo pipefail
script_dir=${0:A:h}
repo_dir=${script_dir:h:h}
revision=$(git -C "$repo_dir" rev-parse --verify "${1:-HEAD}^{commit}")
snapshot_dir="$script_dir/snapshots"
mkdir -p "$snapshot_dir"
archive="$snapshot_dir/Slate-$revision-source.zip"
if [[ ! -e "$archive" ]]; then
  git -C "$repo_dir" archive --format=zip --output="$archive" "$revision:Slate"
  print -r -- "{\"commit\":\"$revision\",\"createdAt\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"archive\":\"Slate-$revision-source.zip\"}" >> "$script_dir/history.jsonl"
fi
print -r -- "$archive"
