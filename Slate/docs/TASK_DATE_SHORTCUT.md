# Mac task date shortcut

Mac **0.9.40** is prepared with **Command-Shift-C** to choose the selected task's scheduled date. Integrated source is **shared UI 0.7.29 / Mac 0.10.31**. Application replacement and restart require the owner's confirmation because Slate is currently running. The prepared build retains the deployed Sync v3 host; integrated Sync v4 remains separately gated.

## Interaction

Click a task, then press Command-Shift-C. A compact calendar appears beside the item, initially focused on its scheduled date or today when none exists. Left/Right move one day; Up/Down move one week, including across month and year boundaries. Enter saves the focused date. Escape or clicking outside cancels without a write. Clicking a date also saves it. Month arrows and Page Up/Down change months; Home/End select the week's Monday/Sunday; Today moves the focus to today.

The shortcut works on ordinary task rows, selected timetable blocks and the timetable's unplaced/carry-over task chips. With multiple tasks selected, it applies only to the focused task. It edits **scheduledDate (예정일)**; deadlines, D-Day reference dates, time ranges, notes, membership and other tasks retain their current values.

Text entry, drafts, inline editing, IME composition, additional modifiers, held-key repeats, Trash and other dialogs block opening. The physical C key supports Korean keyboard layouts. Windows bindings are unchanged. Settings lists the shortcut in all four interface languages.

The calendar traps Tab focus and returns focus after closing. It stays inside the viewport and follows the active theme. Calendar navigation does not mutate task data. Saving runs through the existing queued task mutation/outbox path, checks the current scheduled date before applying, and spreads the latest task so unrelated edits survive. Deleted or unavailable tasks reject the write. Failed saves keep the calendar and chosen date available for retry; in-flight duplicate submission is blocked.

## Verification

- Integrated unit suite: **478 passed**, including five date arithmetic, keyboard-layout and mutation-preservation tests. TypeScript and production bundling passed.
- Prepared deployed-source suite: **476 passed**, plus production/type checks, native synthetic persistence/rollback/restart, keep-both sync, settings, credential-boundary and local-only-boundary checks.
- Nine isolated browser UI checks cover opening/focus, arrows and year boundaries, non-mutating cancellation, Enter/mouse saving, retry and duplicate protection, reload, input/IME/dialog guards, narrow viewports, timetable blocks/chips and Windows behavior. Screenshots were inspected using synthetic tasks only.
- Offscreen, nonpersistent macOS WKWebView verified the file-URL build, keyboard calendar navigation, Escape/focus restoration, opening guards, and Enter saving with other fields preserved. These use DOM keyboard events; actual hardware input in the installed app is not claimed.
- The prepared application passes strict verification with the existing signing identity. The frozen credential helper and embedded Google configuration are preserved. No live task was modified for testing and no server migration was performed.

The prepared app and exact deployed-source ZIP are retained privately under `_local/prepared-mac-0.9.40-task-date/`. Executables, local profiles, private data, authorization files and backups are excluded from Git. The owner's unrelated edits remain in the original checkout; this feature is developed in an isolated worktree based on the latest remote main.
