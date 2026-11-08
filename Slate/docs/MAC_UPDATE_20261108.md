# Mac 0.9.37 installed — Windows 0.6.160 features

Mac 0.9.37 is installed and running at `/Applications/Slate.app`. It uses the shared UI from 0.7.25 with the deployed Sync v3 host. Integrated Mac source is 0.10.27; its Sync v4 deployment remains separately gated. No hosted schema migration was applied.

The update brings Windows 0.6.156–0.6.160 behavior to the installed Mac:

- Time Table's former Personal scope is now Non-work and includes all non-work projects plus Inbox. Existing saved preferences remain valid; Google events remain under All.
- Importance stars retain the existing urgency metadata. Unfinished important D-Days appear in the sidebar, remain usable in its compact form, and respect Work timetable privacy.
- New groups can be created while planning a time block. Project, group and task save atomically, with cancellation and failed-save retry retaining their existing protections.
- Previous timed items can be placed today from the toolbar beside Current time, even with the task panel closed. Mac uses Command-Shift-B with input, IME and held-key guards.

Existing Command-[ behavior, cross-section multiselection, section colors, PDF support and the already-installed local theme schedule are retained. The Windows durable command journal/Undo/Redo and cross-project group movement remain outside this Mac host's capabilities; this update does not claim to add them.

The default [keep-both conflict policy](SYNC_KEEP_BOTH.md) is now active. Startup preserved 31 divergent local/server pairs, retained server originals, created synchronized local conflict copies and drained the pending queue to zero. Full original rows and original outbox history remain stored. No synthetic task was added to the live account. A shared-client fix also prevents Sync v3 settings from calling the unsupported v4 conflict-cache API.

Validation: 470 integrated and 471 installed-source unit tests, TypeScript and production builds, 21 headless Mac UI checks, and the native synthetic rollback/restart/credential-boundary suites passed. The UI checks cover scopes, compact important D-Days, group creation, Command-Shift-B, text/IME/repeat guards, failure/retry and restart. Actual installed settings reports 0.9.37, the new timetable labels/toolbar and keep-both policy, and zero pending changes with a fresh sync timestamp.

The original application, consistent SQLite backups, preferences and an exact installed-source restoration ZIP are preserved privately. Database/outbox contents were identical across the application-file exchange. The frozen credential helper and embedded Google configuration remain byte-identical. All 31 archived server originals and all copies' non-label business fields matched the server after sync. A stable-row comparison found no differences in 820 rows; seven records edited by the owner after the comparison snapshot were excluded. SQLite integrity is `ok` and subsequent automatic sync still reports zero pending. Actual Windows application execution and a newly-created two-device test round trip were not performed.

Private databases, reports, theme preferences, credentials, source ZIPs and executable bundles are excluded from Git. The existing uncommitted theme source work remains untouched in the owner's original checkout.
