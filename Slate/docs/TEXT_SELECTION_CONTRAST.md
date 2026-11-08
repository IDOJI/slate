# Text selection contrast — 2026-11-08

Mac 0.9.39 is installed with this fix. Integrated source is shared 0.7.28 / Mac 0.10.30. The deployed application retains the previous 0.9.38 Sync v3 host, custom theme schedule and Windows 0.6.160 feature baseline. Integrated v4 remains staged; the Windows 0.6.161 release branch is unchanged.

Text selection previously reused `--accent-soft`, the pale fill also used for row selection and hover states. It could blend into the surrounding editor. Shared `::selection` now uses the solid `--blue` emphasis fill and its paired `--on-accent` text color, with text shadows suppressed. The existing 26 palettes already provide readable emphasis pairs; no theme colors or preferences are replaced. The PDF text layer explicitly retains its prior foreground and translucent selection overlay.

Verification used synthetic tasks in an isolated app, without accessing the user profile:

- Actual Shift-Left/Right extended and reduced selection in inline titles, detail titles and memos across all 26 themes: 78 checks passed on both integrated and deployed-source builds. The text and task snapshots stayed unchanged and selection produced no mutation calls.
- Minimal appearance was checked separately. Its two representative theme settings yielded six editor checks with the fixed minimal palette. Before the fix its minimum selection/background contrast was approximately 1.14:1; after the fix it was 4.09:1 or higher.
- In theme appearance, minimum selected-text contrast was 5.88:1 and minimum selection/background contrast was 5.38:1. Screenshots of light and dark editors were inspected. Color measurements resolve CSS `color(srgb)` values and composite transparent ancestor backgrounds.
- A nonpersistent offscreen native WKWebView passed the same 78 theme/editor color and selection-range checks against the deployment candidate. It does not deliver physical keyboard input; the headless Chromium checks above exercise actual Shift-arrow keys.
- All 473 integrated and 471 deployed-source unit tests, TypeScript and production web builds passed. The Mac candidate passed the existing native storage, keep-both, rollback/restart, settings, credential-boundary and signing checks.

No task-data, synchronization, shortcut or theme-scheduling code changed. Live physical selection and native Windows execution are not claimed by the isolated checks.

Installation: the owner approved normal quit/restart. A consistent SQLite backup, preferences and previous app were preserved privately before atomic program exchange. Every category, section, task, outbox and conflict-archive content hash matched both immediately after exchange and after startup. Existing preference values, apart from the advancing sync timestamp, and custom theme-scheduling source were unchanged. The frozen credential helper and embedded OAuth files are byte-identical to 0.9.38. Actual settings showed 0.9.39 and the existing connected account with zero pending changes and a fresh sync timestamp. No user tasks were edited for GUI testing.
