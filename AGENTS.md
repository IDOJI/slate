# Repository working agreement

- The repository root contains `windows/`, `mac/`, `docs/`, and `legacy/`. Keep the Windows and Mac data and synchronization contracts compatible.
- Check Git status and the remote before editing. Fetch or pull only when local work is safe. Preserve existing files, edits, and artifacts. Never force push or discard changes.
- After an app feature or port changes, run the relevant checks, update the version and shared documentation, and record each platform's source, build, and installation status in the [development history](docs/APP_DEVELOPMENT_HISTORY.md).
- Review changes for private data before committing. Commit only the intended Slate changes, create a source snapshot, and push to the current tracking branch as authorized by the owner. Report the commit and any push failure. Verify the remote commit before reporting synchronization.
- From the repository root, save a snapshot with `powershell -NoProfile -ExecutionPolicy Bypass -File legacy/Save-Snapshot.ps1` on Windows or `zsh legacy/Save-Snapshot.sh` on macOS and Linux. Preserve existing snapshots. Recover tasks from application data backups.
- Keep real work materials, company macros, user databases, credentials, private notes, executables, build output, and backups out of Git. Keep `_local` local.
- On Windows, use ordinary C: or D: directories and verify the actual install path. Keep development under `D:\github\<app name>` outside Obsidian vaults. Avoid other drives, UNC paths, and links that bypass these limits.
- The earlier exception for verified duplicate Git objects and temporary records applied only to that relocation. Preserve application source, notes, and attachments.
