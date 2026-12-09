# Slate — Windows and Mac

See [App development history](APP_DEVELOPMENT_HISTORY.md) for the side-by-side version and installation record.

Shared UI **0.7.32** and Mac source **0.10.34** add **D-Day → Project deadlines**. Compare active projects side by side on a shared days-from-today axis. Each marker opens the unfinished task that supplies the project’s latest deadline. [Feature details](FEATURES.md).

On November 19, 2026, Mac 0.9.42 and integrated Mac 0.10.33 / shared UI 0.7.31 received the Windows 0.6.162–0.6.166 Calendar changes. The installed Mac release uses Sync v3. Calendar settings sharing is off by default and requires optional server SQL. [Mac port and verification](MAC_UPDATE_20261119.md).

Windows **0.6.166** prepares opt-in encrypted sharing of calendar connections, names, visibility and iCal display colors using the existing Slate account. Pair each device once with a connection code. The optional server SQL must be applied before enabling it; Mac 0.9.42 implements the same sharing protocol. Existing Google credentials and event contents stay on each device. [Setup, common protocol and Mac handoff](CALENDAR_SHARING.md).

Windows **0.6.165** adds a read-only context menu to timed and all-day Google events with the calendar name and an action to open Google Calendar. Blocks show only title/time. OAuth event colors override calendar colors; iCal uses supplied colors or stable calendar defaults, with local display-color controls in Settings. [Display contract and limitations](GOOGLE_CALENDAR_READONLY.md).

Windows **0.6.164** lets you add multiple private Google iCal calendars, name them and show/hide or disconnect each independently. Existing feeds and Google account connections remain available together; the lower-left sync button reloads all readable calendars. [Connection contract](GOOGLE_CALENDAR_READONLY.md).

Windows **0.6.163** adds a Google Calendar sync button beside theme/settings in the lower-left sidebar. It reloads every connected readable calendar, including hidden calendars, without changing display selections or enabling Google edits.

Windows **0.6.162** makes Google Calendar read-only and displays its timed, repeating and all-day events in All, Work and Non-work timetable views. Open events in Google Calendar to edit them; existing connections, copied tasks and v3 sync are preserved. [Behavior and porting contract](GOOGLE_CALENDAR_READONLY.md).

2026-11-12: Mac **0.9.41 is installed and restarted** with the task-date calendar’s keyboard explanation removed and a shorter popup. Settings verifies 0.9.41; task content and schedules are preserved, with zero pending sync changes. Integrated source is **shared UI 0.7.30 / Mac 0.10.32**. [Details](TASK_DATE_SHORTCUT.md).

2026-11-12: Mac **0.9.40 is installed and restarted** with **Command-Shift-C** to choose the selected task’s scheduled date. Settings verifies the version and shortcut; existing data, preferences and frozen credential helper are preserved, with zero pending sync changes. Integrated source remains **shared UI 0.7.29 / Mac 0.10.31**; the installed app retains Sync v3. [Behavior and verification](TASK_DATE_SHORTCUT.md).

2026-11-08: Mac **0.9.39** is installed with clearer keyboard text selection in task titles and memos. Selected text uses a solid theme emphasis fill with contrasting text, while the existing theme schedule and Sync v3 host are retained. Integrated source is **shared 0.7.28 / Mac 0.10.30**. [Contrast checks](TEXT_SELECTION_CONTRAST.md).

2026-11-08: Mac **0.9.38** fixes task details closing immediately after **Control-click**. Secondary clicks on completion, importance and D-Day controls inspect the task without changing it. Command-click on Mac and Control-click on Windows still select multiple tasks. Integrated source is **shared 0.7.27 / Mac 0.10.29**; the installed app retains Sync v3 and existing custom themes. [Fix and checks](MAC_CONTROL_CLICK.md).

2026-11-08: the deployed Windows branch now has **0.6.161** with the same default **keep-both** Sync v3 policy as installed Mac 0.9.37. The Windows release source is `fec0986` on `codex/windows-0.6.95`; it must be rebuilt/replaced on Windows to change an existing 0.6.160 executable. Shared source is **0.7.26 / Mac 0.10.28**, with v4 still staged. [Windows policy and checks](WINDOWS_SYNC_KEEP_BOTH.md).


2026-11-08: **Mac 0.9.37 is installed** with Windows **0.6.160** features: Non-work timetable scope, important D-Days in the compact sidebar, atomic group creation, and toolbar carry-over with **Command-Shift-B**. The keep-both sync policy is active; 31 conflict pairs were preserved and the live pending queue reached zero. Integrated source is Mac **0.10.27 / shared 0.7.25**. [Deployment and checks](MAC_UPDATE_20261108.md).


2026-11-08: shared UI **0.7.23** integrates Windows **0.6.160** (`3ac5e5f`) with the existing main/Mac changes (`5621fe1`). Mac source remains **0.10.25**; Sync v4 remains staged and requires the existing deployment checks. This source update does not install an app or migrate a server.

Mac additions include native settings/quit shortcuts, Command-[ timetable controls, multi-task movement across sections, theme-specific section headings and WebKit PDF support. See [Mac build/features](../mac/README.md) and [branch/merge notes](MAC_WINDOWS_MERGE_20261031.md). The original Windows release notes are retained below.

## Earlier Windows and Mac releases

2026-11-08: Mac **0.9.36** is prepared with a **keep both versions** sync policy. Detected divergent edits retain the server original and a separate local conflict copy, preserving notes, schedules, completion and Trash state. Integrated source is Mac **0.10.26 / shared 0.7.24**. Hosted v3 is unchanged; v4 remains staged. See [policy and verification](SYNC_KEEP_BOTH.md).

Windows **0.6.160** moves timetable carry-over beside Current time and adds Ctrl+Shift+B, available regardless of the task panel state.

Windows **0.6.159** lets time-block creation choose a new group from search. The group and task save atomically; cancellation leaves no group, and an already-created matching group is reused.

Windows **0.6.158** keeps important D-Days visible in the compact Ctrl+/ project sidebar, with a full-title hover and click-through, and removes the separate heading.

Windows **0.6.157** adds task importance stars and a left sidebar showing unfinished important D-Days. Stars use existing priority metadata and preserve urgency; Work timetable privacy applies to the sidebar.

Windows **0.6.156** renames the timetable Personal view to Non-work and includes all projects outside the `work` or `업무` family plus Inbox. Saved device preferences continue to work.

Windows **0.6.155** adds searchable group selection to time-block creation. Results follow the selected project and include a no-group option.

Windows **0.6.154** allows a project title to be renamed inline by double-clicking. Enter or blur saves, Escape cancels, and validation and failed-write retry retain the draft.

Windows **0.6.153** fixes new timetable blocks appearing to fail after Enter. Complete title directives save immediately, Work/Personal defaults to a matching active project, and saved blocks open on their actual date and scroll into view. Explicitly incompatible projects show a hidden-status notice with an optional All action; scope privacy is preserved. IME, failed-save retry and pending-save guards remain supported.

Windows **0.6.152** adds one-click carry-over scheduling in Time Table → Previous incomplete. Eligible unfinished past blocks move to today at their original times within the current All/Work/Personal view. Untimed/future/already-today items stay put; dates, notes, membership and IDs are preserved. The batch saves atomically with Windows Undo/Redo and failure retry.

Windows **0.6.151** assigns Ctrl+Shift+D to open D-Day and restores Ctrl+D to toggle the selected task's D-Day registration. Existing deadlines are preserved, with scheduled date/today used when no deadline exists; input and modal guards remain. This supersedes 0.6.148's Ctrl+D navigation binding.

Windows **0.6.150** lets D-Day creation choose/search any active project directly in both Timeline and Calendar. All defaults to Inbox and a project tab defaults to that project; changing the selection preserves the title/date. Existing title metadata, D-Day dates and v3 sync remain supported.

Windows **0.6.149** adds All / Work / Personal visibility to Time Table. The existing 업무/work and 개인/personal project-name families filter both time blocks and the unplaced/carry-over lists. The device remembers the selection. Google events and other/unclassified projects appear only in All, keeping them off filtered screens. No task or sync data changes.

Windows **0.6.148** changes Ctrl+D to open D-Day from any workspace view without requiring task selection. It preserves the saved timeline/calendar choice and does not toggle task registration. Existing flag/detail controls handle registration; input, drafts, IME, modal dialogs and held-key repeats are guarded. Settings documents the new shortcut; task data and sync v3 remain unchanged.

Windows **0.6.147** enables task right-click details in ordinary project/group lists and other task lists, including search/history. Keyboard context actions open the same panel. Inline edits save before switching, failed saves keep the editor, and new-task drafts are preserved. Opening details does not change completion or other stored fields. Existing D-Day/calendar behavior, double-click rename, Ctrl+Enter and sync v3 remain available.

Windows **0.6.146** makes memo URLs clickable. When you leave memo editing, HTTP/HTTPS and www addresses appear as underlined links and open in your browser. Memo text remains editable and unchanged in storage; wrapping, scroll, file paste, notes metadata and the fixed bottom subtask entry remain compatible. URLs are not fetched automatically.

Windows **0.6.145** fixes the Add subtask row moving into the middle of the checklist after reordering. The entry row stays below all stored items; Ctrl+Up/Down and mouse moves retain the draft/caret. Enter/Ctrl+N focus that bottom row and new items append. Existing notes, IDs, completion, dates and sync data remain compatible.

Windows **0.6.144** makes subtask entry an inline checklist: write, press Enter and keep typing on the next line. Borderless text wraps/grows, clicking elsewhere saves a new item once, and multiline paste adds separate items. Empty Enter/Escape leave entry and empty Backspace returns to the previous row. Memo, tags, priority, task dates and existing sync data remain compatible.

Windows **0.6.143** starts D-Day Calendar on a real deadline's week instead of the empty beginning of the month. Scroll up/down to continue through months and years; the heading follows the visible week, weekday labels stay pinned, and loading earlier weeks preserves the screen position. Today, month arrows, project filters and reference shortcuts remain available. This is a view change with the existing v3 data/sync contract.

Windows **0.6.142** lets any ordinary project be archived as Legacy from its sidebar right-click menu, including projects with unfinished tasks. The project and its children leave the sidebar and ordinary search/assignment; tasks, groups, notes, completion state, dates, IDs, colors and original order remain stored. The folder beside Projects → Legacy offers inspection, activity history and Restore. Archiving changes only the project row through the existing v3 mutation/outbox; Inbox stays protected.

Windows **0.6.141** fixes startup after moving Slate to D:. Program/data/profile paths now accept normal local folders on C: or D:; other drives, UNC paths and directory junctions remain blocked. Build, packaging, snapshots and the optional OAuth file picker follow the same drive policy. No database migration or credential rewrite is involved.

Windows **0.6.140** aligns each compact-sidebar project color dot and abbreviation on the same horizontal row. The 64px width, project colors and collapse/expand behavior are retained.

Windows **0.6.139** adds Ctrl+/ to open/close the project sidebar through the same action as its header button. The shortcut works across workspace screens while preserving the saved full width, current view and task data; editing, IME, dialogs and held-key repeats are guarded. The button tooltip and Settings shortcut list show the chord.

Windows **0.6.138** adds a collapse/expand button beside Projects. The 64px compact rail keeps project abbreviations, color markers, full-name tooltips, selection/context menus, search, theme/settings and save/sync indicators available while reclaiming workspace width. Expand restores the saved 240–320px width; collapsed state is device-local and survives restart. Task/project data and schema v3 are unchanged.

Windows **0.6.137** adds Ctrl+Tab to alternate between Unplaced and Previous incomplete while Time Table’s task panel is open. Mouse and keyboard use the same selection action, including returning to today for Previous incomplete. Focus follows the chosen filter; collapsed panels, editing, IME, dialogs and held-key repeats remain unaffected. Alt+[ still opens/closes the panel.

Windows **0.6.136** changes Alt+[ into the same open/close toggle as Time Table’s task-panel button. Each fresh press reverses the current state; holding the keys does not repeatedly toggle. Date, filter, scroll and input/modal guards are preserved. Both open and closed states remain device-local across restart.

Windows **0.6.135** adds Alt+[ to reveal Time Table’s left task panel without changing the viewed date, filter or scroll position. Repeated presses keep the panel open; typing, IME and modal dialogs retain their existing input. The preference remains device-local, and the toggle tooltip and Settings shortcut list expose the new chord.

Windows **0.6.134** saves task project/group changes as soon as a search result is selected, with no Apply/Save step. Selecting a different project clears the former group atomically; selecting a group or No group saves immediately. Search typing and cancellation stay non-mutating, duplicate submissions are blocked, and failed choices retain retry/cancel controls with stale-ownership protection. Notes, checklists, schedules, IDs and schema v3 remain unchanged.

Windows **0.6.133** adds position-based top-tab shortcuts and Ctrl-drag ordering. Ctrl+1–9 opens slots 1–9, Ctrl+0 slot 10, and Ctrl+Shift+1 slot 11; hover labels and accessible shortcut hints follow the saved order. Reordering is device-local and never edits tasks. Modifier release, Escape, outside drops and pointer cancellation retain the prior order. Editing and modal dialogs block numeric navigation. Zoom reset moves to Ctrl+Shift+0.

Windows **0.6.132** replaces the dropdown Menu with eleven direct icon buttons across the top: workspace destinations, tags and search. Hover/focus reveals names, selected pages are highlighted, and arrows/Home/End move between buttons. Theme and general settings remain in the footer only. Sidebar backgrounds, text, highlights and focus rings again use each selected myth palette, alongside the themed top bar and workspace; independent project pastels remain unchanged.

Windows **0.6.131** gives every project an independent pastel identity in Time Table, even when its saved project-family color matches other projects. More hues, saturation and lightness variations improve separation in light and dark themes. Sidebar family colors, manual color choices and task data are unchanged.

Windows **0.6.130** recognizes project name families such as `업무_…`, `개인_…` and `PhD_…`, assigns matching colors and persists them through the existing category/outbox path. Existing explicit colors remain pinned; automatic colors follow renamed prefixes and can be restored from the color picker. Order, groups, tasks and schema v3 are preserved.

Windows **0.6.129** restores the original screen icons beside labels in the global Menu, including Time Table, Inbox, Today, Upcoming, D-Day, Calendar, Matrix, Routines and Attachments. Tags, search, theme and settings also retain their corresponding symbols. Menu navigation, counts and task data remain unchanged.

Windows **0.6.128** puts project search, name/manual ordering, group management and creation into small icon-only controls beside the sidebar project title. The global Menu no longer duplicates these controls. Two accessible footer dots show online sync and local saving independently: lime for ready, red for disconnected/failed, amber for processing or confirmation. Hover/focus reveals their meaning.

Windows **0.6.127** moves the current-theme emblem beside the Settings gear in the sidebar footer. It remains an icon-only entry to Theme Settings, with the current theme in its tooltip; general settings remain separate.

Windows **0.6.126** applies the project-sidebar implementation specification: a flat, neutral project-only rail with a fixed header/footer, whole-row ordering, project colors and scoped group management. Routines, attachments, tags and workspace destinations move to the top global menu. Task ownership uses searchable project/group drafts with explicit Save/Cancel; existing identifiers, content, order, count rules and schema v3 remain. See [implementation, UI strings, access paths and validation](PROJECT_SIDEBAR_IMPLEMENTATION.md).

Windows **0.6.125** presents areas as **projects** in all four interface languages. Completed projects can be archived as Legacy from the project menu or project/list manager. Legacy projects, their tasks and their names leave normal navigation/search/assignment; the manager’s Legacy tab retains task/list inspection, activity text and Restore. No tasks, notes, IDs, dates or lists are deleted.

Windows **0.6.124** adds searchable area selection to time-block creation from slots, Ctrl+N and the planning-panel add button. Mouse and keyboard choices preserve family colors, dependent lists and the draft date/time; searching or cancelling never creates or reassigns a task.

Windows **0.6.123** makes the Activity History area filter searchable. Type part of an area name and choose a result with the mouse or keyboard; cancellation keeps the previous filter. All, date and task-title filters remain available.

Windows **0.6.122** adds Activity History from Settings → History and each area menu. Existing local command and completion records become a chronological, area/date/search-filtered report with copy and UTF-8 TXT export. New commands capture historical area/list names in their existing immutable effect JSON; task data, native schema v3 and sync payloads are unchanged. This records saved actions, not measured working time.

Windows **0.6.121** replaces task detail area/list selects with searchable comboboxes and saves ownership immediately when a result is selected. Query typing/cancellation is non-mutating; failure retains the prior saved location and the attempted choice for retry.

Windows **0.6.120** applies the compatible Product v2 workspace: areas/lists, atomic ownership drafts, compact matrix and quick classification, parent/checklist completion confirmation, field-checked commands and persistent local Undo/Redo. IDs and existing data remain. Server-atomic moves/merges and blob migration are gated rather than simulated; see [implementation and release gates](PRODUCT_V2_IMPLEMENTATION.md).

Windows installed-baseline release: **0.6.160**. This ports Mac **0.9.21** (`700625a`) screen/features to WebView2 and completes the Windows Google account bridge. It retains Supabase schema/protocol **v3**; staged v4 source on `main` requires separate server migration and is not deployed by this Windows release. Existing Windows database/account files are preserved. See [Windows build notes](../windows/README.md).

Windows **0.6.119** keeps the matrix Unassigned column within the visible matrix height, scrolling long queues internally while retaining the title-only cards and Inbox category assignment from 0.6.118.

Windows **0.6.118** reduces Eisenhower cards to task titles and removes instructional/empty-zone text and redundant priority selectors. Inbox adds an Unassigned tab with a flat queue of unfinished Inbox tasks and adjacent category drop targets. Assignments preserve existing task content/schedules and keep the queue open for consecutive sorting.

Windows **0.6.117** fixes upside-down text on the Eisenhower Matrix vertical axis. Native upright vertical text keeps Korean and other supported languages readable without rotating the labels.

Windows **0.6.116** adds an A–Z button beside My Categories to restore name order directly. It reuses the existing category-order mutation, preserves task/section data and still allows manual dragging afterward.

Windows **0.6.115** places Time Table first in the sidebar, directly above Inbox. Eisenhower Matrix remains a separate destination before Routines; navigation behavior and task data are unchanged.

Windows **0.6.114** frees sidebar space by placing a single icon-only Settings button beside sync status. Completed tasks, Trash and Recovery are available with counts under Settings → History; existing task/restore screens and data are preserved.

Windows **0.6.113** moves Eisenhower Matrix into its own sidebar destination directly between Time Table and Routines. It opens with one click; the nested Routines tab is removed. Existing classifications, tags and tasks are preserved.

Windows **0.6.112** adds compact up/down controls to each editable subtask and supports Ctrl+Up/Down (Cmd on Mac shared source) while retaining Ctrl+Shift+Up/Down. Moves preserve completion, memo, tags, task placement and a partially entered subtask draft; the chosen order survives restart. No database/sync schema change or Mac binary build/install.

Windows **0.6.111** adds `#tag` task metadata, a dedicated Tags popup with predefined priority tags, and drag-and-drop Eisenhower planning under Routines. Default tags are never assigned automatically. Startup opens today’s Time Table; Ctrl+Shift+T returns to today and the current time. Category quick entry now uses `##category`. Existing notes/checklists, placements and schema v3 are preserved. See [tags and priority planning](TAGS_PRIORITY.md). No Mac binary was built or installed.

Windows **0.6.110** distinguishes attachment paste fields with blue fills, dashed borders and paperclip icons from rose checklist inputs. Keyboard/paste behavior and existing data are preserved.

Windows **0.6.109** adds local PDF attachment preview to task details and Attachment Manager. Page navigation, fit/percentage zoom, selectable text and password-protected documents use bundled PDF.js with no online document viewer or CDN. Existing attachment bytes and task data remain unchanged.

Windows **0.6.108** adds a persistent, focusable Add attachment paste field in task details, including tasks with no attachments. It matches the rose checklist field, supports clipboard images/documents and repeated batches, preserves memo/checklist content and keeps existing previews/storage intact.

Windows **0.6.107** adds an in-app image attachment preview to task details and Attachment Manager. Click a thumbnail or filename to fit the image to the window or inspect its actual size; Escape, the close button and the backdrop dismiss it. Existing attachment data and local storage are preserved.

Windows **0.6.106** makes the D-Day Calendar deadline-first: two deadline chips per date with a full-date list, three date spans per week with a separate hidden-span list, two display modes, compact upcoming legend and category-filtered summaries. Colors match the Timeline and the existing detail/completion/undo flow is retained. See [requirements and validation](DDAY_CALENDAR_UX.md).

D-Day category tabs in both Timeline and Calendar include direct creation with a native reference-date field. Cmd/Ctrl+N follows the current category, All uses Inbox, and calendar creation reveals the new reference month. Installed Mac **0.9.17** / shared **0.6.75** preserves existing data/sync/credentials and excludes staged v4/Google extensions.

Task details use a compact document-style editor and keyboard-first flat checklist: Cmd/Ctrl+Shift+L starts an item, Enter continues, and row completion/reorder remain separate from the parent task. Local saving/failure and device sync are shown distinctly. Schedule/time, organization, memo and checklist follow a consistent hierarchy; existing notes/data/credentials remain unchanged. Installed-baseline shared UI **0.6.74** / Mac **0.9.16** backports this feature without deploying the staged Sync v4/Google extensions.

Sidebar category order: names sort alphabetically by default; dragging above/below another category saves a manual order, and the category context menu offers Move up/down and Reset to name order. Manual ranks use the existing category data/outbox path and survive restart; no new server schema or credential changes. Installed-baseline shared UI **0.6.73** / Mac **0.9.15** backports only this feature, retaining the staged Sync v4/Google deployment gate.

Calendar task editing: Calendar/Time Table existing tasks now use the same right-side Task Detail panel from double-click, Enter, right-click or keyboard context actions, including unplaced cards. The duplicate lower timetable inline editor is removed; regular task-list inline editing and new-task creation remain. Installed-baseline shared UI **0.6.72** / Mac **0.9.14** preserves task data, synchronization and the byte-identical frozen credential helper without deploying staged Sync v4/Google extensions.

Calendar date display: installed-baseline shared UI **0.6.71** / Mac **0.9.13** puts weekdays immediately beside timetable dates. Settings → Calendar offers locale automatic / YYYY-MM-DD / MM-DD-YYYY / DD-MM-YYYY and full/short weekdays with a preview. The device-local preference also formats month-calendar selected dates and D-Day date labels. Actual dates, task data, synchronization and the frozen credential helper are unchanged; staged Sync v4/Google extensions are not installed by this UI backport. Shared source **0.7.3** / Mac **0.10.3** also includes it and retains the staged Sync v4 deployment gate.

Sync safety release: shared UI **0.7.1** / Mac **0.10.1**. SQLite + Supabase remain in place; atomic edit baselines, three-way field merges, explicit conflict choices and durable incremental cursors replace blind whole-row overwrites in updated clients. **Staged, not deployed:** apply `windows/supabase/sync-v4.sql` after `schema.sql` and verify server version 4 before installing. Hosted access needs owner approval; Windows native and live two-device checks are separate. See [sync upgrade and verification](SYNC.md).

Google Calendar source feature (introduced in shared UI **0.7.0** / Mac **0.10.0**): account-first settings, selected calendars, timed/all-day create, ETag-safe edit/delete and incremental polling. Ordinary settings show Google sign-in, not Cloud or JSON setup; developer import requires SLATE_DEVELOPER_SETTINGS=1. Account 2-step verification and the developer project are ready; Calendar API terms approval and OAuth client provisioning remain. This feature is not installed or a verified live Mac/Windows connection. No free trial, subscription or billing setup is used. See [Google Calendar setup and validation](GOOGLE_CALENDAR.md).

Installed-baseline UI: **0.6.70** · Mac **0.9.12**. D-Day has Timeline and an independent D-Day-only Calendar, with differently colored horizontal date ranges continuing by week from today to each reference date. Past dates are dashed; month navigation, Today and reference jump chips preserve tasks and filtered colors. The selected view survives restart. Calendar bars open safe details or the confirmed right-click removal menu; existing Command+Z and persistent Recovery remain available. This UI-only backport preserves the installed synchronization contract and frozen credential helper; staged Sync v4/Google extensions are not deployed by it. The compact sidebar, new Mac icon and timetable controls remain unchanged. Shared source **0.7.2** / Mac **0.10.2** also includes this view and retains the staged Sync v4 deployment gate.

Shared UI source: **0.6.64**, Mac source release: **0.9.5** (initial shared UI port from GitHub `3a3b8f5`, frozen credential broker). Command+Z on Mac / Ctrl+Z on Windows undoes D-Day flag changes alongside completion and deletion in the current session. The timetable aligns its headings and body and offers a persistent draggable calendar/task divider. The sidebar keeps one Settings button and noninteractive sync status visible while navigation scrolls. Mac 0.9.0's Google OAuth features and timeline-only D-Day are preserved. Broker verification, installation and live account migration are separate stages; see the [Mac deployment note](../mac/README.md).

```
Repository root
  windows/  React/TypeScript UI + C# WebView2/SQLite host
  mac/      Objective-C/AppKit/WKWebView/SQLite Mac application
  docs/     Shared features, data contract and workflow
  legacy/   Source snapshot tools
```

Start with [Windows build instructions](../windows/README.md), [Mac build and sync instructions](../mac/README.md), [interface languages](LANGUAGES.md), and [feature contract](FEATURES.md).

The shared React UI/domain/sync code currently lives in `windows/src`. The Mac build reuses it and supplies platform adapters for WKWebView, SQLite, owner-only preferences and Keychain. Keep both bridge transports working when editing shared source. Installable Mac builds require a stable code-signing identity; automatic Keychain access never requests a password dialog and pauses online sync safely if access is unavailable.

A fixed self-signed main-app identity does not guarantee uninterrupted Keychain access after updates. Mac 0.9.1 implements a separately signed frozen XPC credential module and a native-menu-only legacy-sync migration. Mock store/client checks, signed XPC peer checks and identical-helper ping checks across two main-app builds pass. Installed startup/UI and database preservation are verified. Live migration and explicit access recheck restored the existing Supabase account with zero pending changes; Command+Q/relaunch preserved login and automatic sync with no observed password UI, and Command+comma opens settings. Windows end-to-end exchange remains unverified. See the [signing and partition boundary](ARCHITECTURE.md#mac-signing-and-legacy-keychain-partitions).

Use the same Supabase project and account on each device through app settings. No account credentials or production database are included here.
