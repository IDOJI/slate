# Mac task date shortcut

Mac **0.9.41** is installed and restarted with the visible keyboard-help footer removed. The shorter calendar retains its existing keyboard and mouse controls; Settings continues to list the shortcut. Integrated source is **shared UI 0.7.30 / Mac 0.10.32**. Type checking, production builds, 476 deployed-source unit tests, native synthetic checks and the existing nine isolated UI checks passed. The synthetic screenshot confirms the footer is absent. The running application’s Settings verifies 0.9.41 after the owner’s explicit installation/restart approval.

Mac **0.9.40** was installed and restarted on **2026-11-12** with **Command-Shift-C** to choose the selected task's scheduled date. Integrated source is **shared UI 0.7.29 / Mac 0.10.31**. The owner explicitly approved installation, restart and push to `IDOJI/slate` main. The installed build retains the deployed Sync v3 host; integrated Sync v4 remains separately gated.

## Interaction

Click a task, then press Command-Shift-C. A compact calendar appears beside the item, initially focused on its scheduled date or today when none exists. Left/Right move one day; Up/Down move one week, including across month and year boundaries. Enter saves the focused date. Escape or clicking outside cancels without a write. Clicking a date also saves it. Month arrows and Page Up/Down change months; Home/End select the week's Monday/Sunday; Today moves the focus to today.

The shortcut works on ordinary task rows, selected timetable blocks and the timetable's unplaced/carry-over task chips. With multiple tasks selected, it applies only to the focused task. It edits the **scheduled date** (`scheduledDate`); deadlines, D-Day reference dates, time ranges, notes, membership and other tasks retain their current values.

Text entry, drafts, inline editing, IME composition, additional modifiers, held-key repeats, Trash and other dialogs block opening. The physical C key supports Korean keyboard layouts. Windows bindings are unchanged. Settings lists the shortcut in all four interface languages.

The calendar traps Tab focus and returns focus after closing. It stays inside the viewport and follows the active theme. Calendar navigation does not mutate task data. Saving runs through the existing queued task mutation/outbox path, checks the current scheduled date before applying, and spreads the latest task so unrelated edits survive. Deleted or unavailable tasks reject the write. Failed saves keep the calendar and chosen date available for retry; in-flight duplicate submission is blocked.

## Verification

- Integrated unit suite: **478 passed**, including five date arithmetic, keyboard-layout and mutation-preservation tests. TypeScript and production bundling passed.
- Prepared deployed-source suite: **476 passed**, plus production/type checks, native synthetic persistence/rollback/restart, keep-both sync, settings, credential-boundary and local-only-boundary checks.
- Nine isolated browser UI checks cover opening/focus, arrows and year boundaries, non-mutating cancellation, Enter/mouse saving, retry and duplicate protection, reload, input/IME/dialog guards, narrow viewports, timetable blocks/chips and Windows behavior. Screenshots were inspected using synthetic tasks only.
- Offscreen, nonpersistent macOS WKWebView verified the file-URL build, keyboard calendar navigation, Escape/focus restoration, opening guards, and Enter saving with other fields preserved. These use DOM keyboard events; actual hardware input in the installed app is not claimed.
- The installed application and prepared candidate pass strict verification with the existing signing identity. The frozen credential helper and embedded Google configuration are preserved. No live task was modified for testing and no server migration was performed.

The prepared app and exact deployed-source ZIP are retained privately under `_local/prepared-mac-0.9.40-task-date/`. Executables, local profiles, private data, authorization files and backups are excluded from Git. The owner's unrelated edits remain in the original checkout; this feature is developed in an isolated worktree based on the latest remote main.

## Installation verification — 2026-11-12

The running application’s Settings reports **0.9.40** and lists **Command-Shift-C** with arrow-key movement and Enter saving. Startup reaches connected sync and locally saved status. The native save-and-quit path was used before the atomic application exchange. The previous app, a consistent verified SQLite backup, preferences and the installation report remain in a private local backup.

All category, section, task, outbox and preserved-conflict table content hashes match before replacement and after restart. Preferences were identical across the app exchange; the original frozen credential helper and embedded provider configuration remain byte-identical. Post-restart database integrity is `ok`, there are no foreign-key violations and pending sync changes are **0**. No live task date was changed for verification. The owner resumed using the app, so no further UI manipulation or installed-app calendar save test was performed.

## Calendar cleanup installation — 2026-11-12

The native save-and-quit path and atomic app exchange installed **0.9.41**, and the restarted application’s Settings reports that version. The previous application, consistent verified SQLite backup, preferences and original source artifacts remain privately preserved. The installed application passes strict verification with the original signer; the frozen credential helper and provider configuration are byte-identical.

Database and preferences were identical across application replacement. After restart, all task content, schedules, membership and other business fields still match the backup. One task’s `updated_at` refreshed during the time-block selection check, adding one acknowledged outbox entry; those table hashes therefore differ from the backup. All other compared tables match. Integrity is `ok`, there are no foreign-key violations and pending changes are **0**. Calendar layout and keyboard behavior were verified in the isolated synthetic UI; no live date was saved for testing.
