# Repository working agreement

- App source is organized as `<App>/windows`, `<App>/mac`, and `<App>/docs`.
- Before editing, inspect git status and fetch/pull only when it will not overwrite uncommitted work. Never force push or discard changes.
- After an authorized app feature change, run relevant checks, update version and shared feature/porting documentation, inspect the diff for personal data, then commit and push to this repository as requested by the owner. Report the commit and any push failure; do not claim sync if it failed.
- Preserve user databases, tokens, local profiles and backups. Never commit credentials, actual task data, executable builds or private Obsidian notes.
- Do not delete files. Preserve earlier artifacts. On Windows, access C: only; ask the user to copy required files from other drives to C: before using them.
- mac is currently a porting scaffold, not an implemented application. Preserve the Windows data and synchronization contract when adding Mac support.
