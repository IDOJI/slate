# Source snapshots and recovery

Create a source-only ZIP from the repository root. Pass a commit as the optional argument to snapshot an older revision.

```powershell
git log --oneline
powershell -NoProfile -ExecutionPolicy Bypass -File legacy/Save-Snapshot.ps1
```

On macOS and Linux, run `zsh legacy/Save-Snapshot.sh`. Snapshots are stored in `snapshots/` and recorded in `history.jsonl`. Both are local and ignored by Git. A snapshot for the same commit is reused.

To restore the source, extract the ZIP to a new folder and follow the platform build guide. On Windows, use an ordinary folder on C: or D:. Restore task data separately from SQLite backups or the configured Supabase project. [Windows build](../windows/README.md) · [Mac build](../mac/README.md) · [Development history](../docs/APP_DEVELOPMENT_HISTORY.md)
