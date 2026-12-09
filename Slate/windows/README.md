# Slate shared Windows UI 0.7.32 — upstream 0.6.166

**D-Day → Project deadlines** compares in-progress projects on a shared days-from-today axis. Open a project from its heading or open the source task from its deadline marker. [Feature details](../docs/FEATURES.md).

Settings → Calendar now includes opt-in **Calendar sharing across devices**. After the optional server migration, start sharing on one device and enter its connection code once on another compatible device signed into the same Slate account. Connections, names, visibility and iCal display colors are encrypted before upload. Google OAuth approval remains per device; event contents and credentials are excluded. Mac 0.9.42 implements the same sharing protocol. [Setup and compatibility](../docs/CALENDAR_SHARING.md).

Right-click a timed or all-day Google event to see its calendar name and open it in Google Calendar. Shift+F10 also opens the menu; Escape restores block focus. Repeated Google labels and inline open buttons have been removed from blocks. OAuth colors follow event overrides, then the calendar RGB/palette; iCal colors use supplied metadata or distinct stable defaults. Settings → Calendar includes a local display-color picker and reset for each iCal feed. Private feeds may omit Google's colors, so exact provider color matching requires Google-account access. [Display and porting contract](../docs/GOOGLE_CALENDAR_READONLY.md).

Settings → Calendar now supports multiple private iCal addresses with optional names, per-calendar display checkboxes and individual disconnect controls. Additions preserve existing feeds and are checked by default; duplicate addresses reuse the saved connection. Existing Google account calendars can appear alongside private feeds. Addresses/caches remain device-encrypted and are excluded from generic bridge settings access. The global sync button includes hidden feeds, and all Google editing remains disabled. [Behavior and porting details](../docs/GOOGLE_CALENDAR_READONLY.md).

The lower-left sidebar now includes **Sync all Google calendars**, available in every screen and in the compact sidebar. It reloads every readable connected calendar, including those unchecked for display, while retaining calendar choices and automatic-sync preferences. Progress blocks duplicate clicks; completion/failure feedback and retry are available. A failure in one calendar still allows remaining calendars to be read. Google remains read-only. [Contract](../docs/GOOGLE_CALENDAR_READONLY.md).

Google Calendar is now read-only. Timed, repeating and all-day events and calendar controls remain visible in All, Work and Non-work. Context menu actions, double-click and Enter open Google Calendar; in-app Google edits, creation, deletion, sending and task imports are unavailable. Existing connections and copied tasks remain. New OAuth grants request read-only event access; native writes are blocked even for previous owner grants. [Details and Mac porting contract](../docs/GOOGLE_CALENDAR_READONLY.md).

For the existing hosted v3 service, build **Windows 0.6.166 from `codex/windows-0.6.95` (`04c130f`)**. It enables keep-both copies without a server migration. Shared main retains its separate v4 deployment gate; updating source alone does not replace an installed Windows executable. [Policy and verification](../docs/WINDOWS_SYNC_KEEP_BOTH.md).

2026-11-08: Mac 0.9.37 now runs the 0.6.160 feature set on its existing v3 host. Shared 0.7.25 keeps v3 settings away from unsupported v4 conflict-cache methods; integrated v4 remains staged. See [Mac deployment](../docs/MAC_UPDATE_20261108.md).

Shared source **0.7.24** adds default keep-both conflict preservation and matching native archive/copy transactions. Integrated Sync v4 requires the updated staged migration; it is not deployed to the hosted v3 service. See [policy and checks](../docs/SYNC_KEEP_BOTH.md).

2026-11-08: shared UI **0.7.23** integrates Windows **0.6.160** (`098430d`) with the existing main/Mac changes (`5621fe1`). Mac source remains **0.10.25**; Sync v4 remains staged and requires the existing deployment checks. This source update does not install an app or migrate a server.

Validation for this integration (2026-11-08): TypeScript checking, production web build, the full TypeScript unit suite, 174 Windows native self-tests and synthetic SQLite sync baseline/conflict/restart checks passed. Twenty-two headless UI checks passed for group creation, important D-Days, compact sidebar, timetable scopes and carry-over. The UI runs used an isolated Mac bridge; Windows durable Undo/Redo is covered by native tests, and Mac carry-over Undo/Redo is not added. No Mac binary, installed-user profile, hosted migration or live two-device synchronization was tested.

2026-10-25: Windows 0.6.135 (`2a307e2`) is reflected locally: task project/group selection saves immediately, and Alt+[ (Option+[ on Mac) reveals the Time Table task panel. Mac 0.9.32 / shared 0.6.135 is prepared and tested but **not installed**; the actual online app remains 0.9.30 / shared 0.6.120 because the existing signing Keychain still fails. Integrated source is Mac 0.10.22 / shared 0.7.19, with Sync v4 staged only. No credentials, user tasks or server configuration changed. [Current port status](../docs/MAC_UPDATE_20261025.md). Earlier release notes below are historical; the 0.6.134 immediate-save behavior supersedes the former explicit Save step.

2026-10-24: Windows 0.6.133 is integrated and tested. Mac 0.9.31 is prepared but **not installed**: stable signing is blocked by the existing macOS Keychain. The actual installed app remains 0.9.30; credentials/data are untouched. Integrated source is Mac 0.10.21 / shared 0.7.18. See [port status](../docs/MAC_UPDATE_20261024.md) for imported features, verification and Mac compatibility limits. Earlier release notes below are historical.

Sync v4 requires the additive server migration in [SYNC.md](../docs/SYNC.md) before installation. On Windows, run `powershell -NoProfile -ExecutionPolicy Bypass -File tests/run-sync-offline.ps1` for synthetic native SQLite baseline/conflict/restart checks; this harness has been prepared but not run on the Mac build host.



# Slate Windows 0.6.160

The “Move to today at previous times” action is now beside Current time at the top right of the timetable, including while the task panel is closed. Ctrl+Shift+B invokes it when the timetable is active; inputs, dialogs, IME composition and key repeats are guarded. Existing scoped selection, atomic save, undo and retry behavior remain.

Validation: TypeScript/Vite, 19 shortcut/timetable/language checks, 174 native checks and seven isolated UI scenarios passed, including narrow layout, Work filtering, input guards, keyboard activation, undo, failure retry and restart.

Time-block creation can add a new group directly from group search, including in projects without groups. Select the create option and save the block; the project, new group and task are committed parent-first in one atomic mutation. Canceling or a failed write leaves no new group. A matching group created meanwhile is reused, project changes clear the pending choice, and title directives and an initially new project are supported.

Validation: TypeScript/Vite, 34 relevant creation and language checks, 174 native checks and 10 isolated UI scenarios passed, covering new/empty projects, group search, keyboard and IME, duplicate names, project changes, cancellation, failure retry, atomic creation and restart.

Important D-Days remain visible when Ctrl+/ collapses the project sidebar. Compact entries show the D-Day and a truncated title, with the full title available on hover and to assistive technology; clicking still opens the task. The separate heading is removed. Work timetable privacy filtering and the existing sidebar preference remain unchanged.

Validation: TypeScript/Vite, five language checks, 174 native checks and five synthetic UI scenarios passed, including collapsed and expanded navigation, title accessibility, click-through, privacy and restart.

Task rows now have an importance star using the existing priority metadata; urgency is preserved. Unfinished important D-Days appear in the left sidebar in deadline order, with clickable D-Day counts and titles. The Work timetable scope restricts this list to Work projects, preserving filtered-view privacy. The existing local preference and synced task schema are unchanged.

Validation: TypeScript/Vite, 30 priority/calendar/language checks, 174 native checks and four synthetic UI scenarios passed, covering star persistence, urgency, deadline navigation, work-view privacy, unstar and native restart.

Time Table now labels the former Personal view Non-work and includes all active non-work projects and Inbox. Work continues to match the existing 업무/work project-name family. Google events remain under All. The stored local Personal scope is retained and automatically uses the new behavior. Task and project data are unchanged.

Validation: TypeScript/Vite, nine scope/language checks, 174 native checks and 21 synthetic UI scenarios passed, covering scope classification, Inbox and other projects, saved settings, creation, carry-over, privacy and restart.

The time-block Group field now offers searchable selection, matching the Project field. Results contain only active groups in the selected project, plus a no-group choice; changing projects clears incompatible groups. Keyboard, IME, cancellation and normalized text search follow the existing picker behavior.

Validation: TypeScript/Vite, 14 related checks, 174 native checks and six isolated UI scenarios passed, covering searchable group selection, normalized matching, keyboard/IME, cancellation, project switching, block creation and restart. Tests use synthetic profiles.

Double-click the project title to edit it in place. Enter or clicking outside saves, and Escape cancels; keyboard users may activate the title with Enter. The existing normalized name validation and queued mutation apply, preserving the draft on validation or save errors and guarding against overwriting a concurrently renamed project. IME composition is respected.

Time-block creation now saves with Enter even when a complete quick-input directive has an open suggestion list; Tab still applies a suggestion. Work/Personal starts with an active project in the selected scope rather than silently saving into hidden Inbox. An incompatible explicit project (or a scope with no matching project) shows a warning and an optional explicit All action before saving, plus a saved-but-hidden notice afterward. Filtered views never switch to All automatically. Successful creation keeps the timetable open on the saved date, scrolls to the new block and focuses it, including when a date directive changes the day. IME confirmation does not submit early. Pending saves cannot be dismissed with Escape, and failures retain the draft for retry. Existing data and schema/sync v3 remain compatible.

Validation: TypeScript/Vite, 49 related scope/quick-input/creation/language checks, 174 native checks and 26 isolated UI scenarios passed. These cover Enter creation, metadata, visibility, selected times, scroll/focus, IME, invalid input, failure retry, pending-write guards, existing classification/carry-over behavior and persistence. Light/dark captures were inspected; all tests use synthetic profiles.

Validation: TypeScript/Vite, 12 organization and language checks, 174 native checks and five isolated UI scenarios passed, covering double-click, Enter/blur/Escape, duplicate names, IME, failure retry and restart. Tests use synthetic profiles.

Time Table → Previous incomplete now has a “Move to today at previous times” button with the eligible count. It moves unfinished tasks with an actual past scheduled date and valid start/end times to today, preserving their times and all other task fields. The current All/Work/Personal visibility limits the batch; untimed items, future scheduled blocks, completed/deleted/Legacy tasks and existing today placements remain unchanged. Overlaps retain their original times and render side by side. The latest snapshot is revalidated and one atomic mutation records the batch, with Windows Undo/Redo support. Repeated clicks are guarded and failed writes keep the list available for retry. No task copies, schema changes or external calendar writes are introduced.

Validation: TypeScript/Vite, 26 related timetable/scope/language checks, 174 native checks and six isolated UI scenarios passed. Checks cover exact times, overlap, metadata preservation, exclusions/scope, whole-batch Undo/Redo, failed-write retry, duplicate-click prevention and native restart. Light/dark captures were inspected using synthetic profiles; actual user tasks were not read or uploaded.

Ctrl+Shift+D opens the D-Day view; Ctrl+D toggles D-Day registration for the selected task in ordinary task views. Enabling retains an existing deadline or defaults to the scheduled date/today, and disabling retains the reference date. The shortcuts use the physical D key across keyboard layouts and respect text input, drafts, dialogs, IME and repeat guards. This supersedes the navigation binding in 0.6.148. Existing task records and schema v3 remain compatible.

Validation: TypeScript/Vite, 13 D-Day/language checks, 174 native checks and 10 isolated UI scenarios passed. Checks covered both chords across workspace screens, selected tasks, deadline preservation/defaulting, timetable selection and undo, keyboard layouts, input/dialog guards and restart. No actual user task data was opened or uploaded.

The D-Day creation form now offers a searchable project selector in both timeline and calendar. It starts with the current project tab, or Inbox on All, and includes active projects even if they have no D-Day entries. Choosing a different project keeps the title, date and tags; any prior `##` project directive is cleared so the selected project is the one saved. A later title directive remains supported and appears in the selector. Project identity and date are checked against the latest snapshot before the existing atomic creation mutation. Deleted and Legacy projects cannot be selected; the draft remains available on validation or save errors. Task schema and sync v3 remain unchanged.

Validation: TypeScript/Vite, 30 related creation/quick-task/language checks, 174 native checks and 14 isolated UI scenarios passed. Checks cover project search and selection in timeline/calendar, tabs and Inbox defaults, title/date/tag retention, keyboard selection/cancellation, D-Day group behavior, reference dates and restart. Light/dark layouts and existing accessibility/language behavior were checked with synthetic profiles only.

Time Table has All / Work / Personal visibility buttons. Project names beginning with 업무 or work select Work; 개인 or personal select Personal (using the existing project-family separators). The chosen view filters both scheduled blocks and the unplaced/previous-incomplete lists and is retained on this device across visits and restarts. Switching clears the previous selection/detail and active gestures. Google events and projects without an explicit matching family appear only in All; the Google toolbar is also hidden in filtered views. A storage failure is shown and the current filter remains active for the session. No task, project or sync data is changed by switching views.

Validation: TypeScript/Vite, 22 related visibility/timetable/language checks, 174 native checks and seven isolated UI scenarios passed. Checks covered work/personal/unclassified tasks, scheduled/unplaced/overdue lists, timed and all-day Google events, detail closing, restart and navigation persistence, storage failure and dragging a visible task. A synthetic work-view screenshot was inspected; no actual user task data was opened or uploaded.

In 0.6.148 Ctrl+D opened the D-Day screen; 0.6.151 supersedes that binding with Ctrl+Shift+D. The current D-Day calendar/timeline preference is preserved. Physical KeyD supports Korean keyboard layouts; input fields, creation/inline drafts, IME, dialogs, extra modifiers and held-key repeats retain their current interaction. Settings → Shortcuts describes both current actions. The shared handler also recognizes Cmd; no Mac binary is built/installed.

Validation: TypeScript/Vite, 13 related D-Day/language checks, 174 native checks and nine synthetic UI scenarios passed. UI checks cover all workspace destinations, selected/unselected tasks, absence of task writes from navigation, Korean key layout, repeats/modifiers/IME, input/draft/dialog guards, shortcut help, calendar preference/restart and existing flag/detail registration dates. Only isolated test profiles were opened.

Right-clicking a task now opens its detail/settings panel in ordinary project, group, Inbox, Today, Upcoming, search, completed and trash lists, matching the existing calendar/D-Day behavior. Shift+F10 and the context-menu key use the same route. The clicked task becomes the sole selection; opening a panel does not complete or modify it. Pending inline title edits save before switching, failed saves retain the editor, and unsubmitted new-task drafts stay available. Double-click inline editing and Ctrl+Enter remain available. Trash details retain read-only editing; notes format and sync v3 are unchanged.

Validation: reproduced the missing project right-click action in 0.6.146; TypeScript/Vite, 41 related title/selection checks, 174 native checks and 15 isolated UI scenarios passed in 0.6.147. Checks include project/group rows and nested targets, selection/panel switching, keyboard context actions, other list/search/history views, inline-save failure/retry, draft retention, detail editing/restart and D-Day regressions. Light/dark captures were inspected. Only synthetic test profiles were opened.

Memo web addresses now become clickable links when the memo field is not being edited. HTTP/HTTPS and www addresses use the existing native URL opener; clicking ordinary memo text still enters plain-text editing, and Tab/Enter can focus/open links. A text mirror follows textarea wrapping, resize and scrolling. The memo is stored exactly as plain text: no Markdown/HTML conversion, URL fetching or preview requests. File paste, notes metadata, subtasks and v3 sync remain compatible; archived memos stay read-only while their links can be opened.

Validation: TypeScript/Vite, 12 related model/language checks, 174 native checks and 21 isolated synthetic UI scenarios passed. Checks cover memo mouse/keyboard links, live editing, wrapping/scroll alignment, literal text, URL-open retry, file paste, archived notes, restart, and existing fixed-bottom/fluid subtask entry. Light/dark screenshots were inspected. Actual user notes and credentials were not read or exported.

The Add subtask row now stays once at the bottom of the checklist, independently of row order. Ctrl+Up/Down and mouse reorder only stored items. Enter/Ctrl+N from an existing item focus this bottom row, and new entries append at the end. Reordering preserves a draft's text/caret; empty Up/Backspace returns to the actual last item. Existing-row multiline paste still edits/inserts at that row. This supersedes 0.6.144's row-relative composer position without changing the notes format or task/sync data.

Validation: the dedicated regression reproduces the displaced entry row in 0.6.144 and passes in 0.6.145. TypeScript/Vite, 14 related model checks, 174 native checks and 25 isolated UI scenarios passed, including new-last-item keyboard moves, mouse reorder with a draft/caret, bottom appending, paste, completion/retry and restart. Light/dark screenshots were inspected. Only synthetic profiles were opened.

Subtasks now read as an inline checklist with borderless, automatically growing text. Enter saves the current new item and keeps typing on the next row; clicking elsewhere saves it once, empty Enter leaves entry, Escape cancels the unsaved draft, and empty Backspace returns to the previous item's end. Paste multiple lines to insert separate items atomically. Existing Ctrl+N insertion, Ctrl+K completion, reordering and links remain available; row controls appear on hover/focus. The existing notes codec and v3 sync contract are unchanged.

Validation: TypeScript/Vite, 22 related unit/language checks, 174 native checks and 24 isolated synthetic UI scenarios passed. Checks include continuous/blur entry without duplicates, IME guards, wrapping/Shift+Enter, atomic paste/limits, retry, draft-preserving reorder, keyboard completion and restart. Light/dark screenshots were inspected. Actual user databases and credentials were not read or exported.

D-Day Calendar opens with the selected reference's week, or the nearest upcoming deadline (latest past deadline when all are overdue; today when empty), at the top. Its own scroll area continues through earlier/later months without duplicated boundary weeks; weeks load in either direction while retaining the visible date/pixel position. The month heading and summary follow scrolling, weekday headings stay visible, and Today/month/legend navigation still works. Rendering retains at most 78 weeks. Task data and schema v3 are unchanged.

Validation: TypeScript/Vite, 37 related unit checks, 174 native checks and 21 isolated UI scenarios passed, including continuous scrolling, bounded rendering/anchor preservation, accessibility/languages, completion/undo and restart. Light/dark screenshots were inspected. See [D-Day Calendar notes](../docs/DDAY_CALENDAR_UX.md).

Projects can be archived from the sidebar right-click menu even when tasks remain unfinished. Legacy hides the project and its tasks from normal navigation/search/assignment without completing, deleting or reparenting them. Projects → folder icon → Legacy retains task/group inspection, history and Restore. Restoring returns the original IDs, completion state, colors and order. Windows 0.6.142. Validation: TypeScript/Vite, 51 related model/language checks, 174 native checks and seven native UI scenarios passed with synthetic data.

Slate now starts from an ordinary local folder on C: or D:, including the adjacent Slate-data database and WebView profile. Paths on other drives, UNC shares and reparse-point directories stay blocked. Build/package/source-snapshot scripts and optional OAuth JSON selection accept C:/D: consistently; the .NET compiler remains on the Windows system drive. Move/copy the program and Slate-data together after closing Slate, preserving the previous copy. Windows 0.6.141. Validation: TypeScript/Vite built on D:, 174 native checks passed with separate C: and D: synthetic stores, and eight UI scenarios passed from the D: executable/profile.

Compact project rows now place the color dot beside the abbreviation on the same vertical center, instead of positioning the dot above the name. The rail stays 64px wide, with existing colors, tooltips, selection and Ctrl+/ behavior. Windows 0.6.140. Validation: TypeScript, Vite, 167 native checks, eight existing sidebar UI scenarios and visual inspection of light/dark captures passed.

Ctrl+/ now opens/closes the project sidebar with the same action as the header icon. The chord is global across workspace screens, keeps the stored full width/current view and ignores text input, IME, drafts, modal dialogs and held-key repeats. The button tooltip and Settings → Shortcuts show the shortcut. Existing Ctrl+Tab and Alt+[ Time Table bindings and task/sync data are preserved. Windows 0.6.139. Validation: TypeScript, 11 focused unit checks, 167 native checks and 15 isolated native UI scenarios passed.

The project header now has a collapse/expand icon. Collapse uses a 64px rail with project abbreviations/color dots, full-name tooltips, project selection/context menus and search. Sync/local indicators and theme/settings stay in a fixed compact footer. Expand restores the previously resized 240–320px width and all header controls. Both states persist device-locally; current view, Time Table date/scroll and task/project data are preserved. Windows 0.6.138. Validation: TypeScript, 22 focused unit checks, 167 native checks and 19 isolated native UI scenarios passed, including the existing project-management and Time Table shortcut suites.

Ctrl+Tab switches Unplaced / Previous incomplete while the left task panel is open, with the same date behavior as mouse selection. Focus follows the selected filter without scrolling. Collapsed panels, editing, IME, dialogs, held-key repeats and other screens are unaffected. Alt+[ continues to open/close the panel. Settings → Shortcuts and the filter tooltip expose the chord. No task, DB or sync fields change. Windows 0.6.137. Validation: TypeScript, 29 focused unit checks, 167 native checks and seven isolated native UI scenarios passed.

Alt+[ toggles the left task panel open or closed, matching its mouse button. Both states display the shortcut, preserve date/filter/scroll and survive restart; held-key repeats and input/modal guards remain. No task or sync fields change. Windows 0.6.136. Validation: TypeScript, 28 focused unit checks, 167 native checks and four isolated native UI scenarios passed.

Alt+[ reveals the left task panel in Time Table. Already open panels remain open; the current date, unplaced/carry-over filter and scroll position are preserved. Input fields, IME, AltGr, key repeats and modal dialogs are guarded, and other screens are unaffected. The collapsed toggle tooltip and Settings → Shortcuts list the chord; expanded state uses the existing device-local preference. Task data and schema v3 remain unchanged. Windows 0.6.135. Validation: TypeScript, 28 focused unit checks, 167 native checks and four isolated native UI scenarios passed (`tests/ui-timetable-panel-shortcut.mjs`).

Task detail project/group search results now save immediately when selected. A project change atomically clears an incompatible group; group and No group selections save without Apply. Typing/cancelling search writes nothing. Duplicate submissions are blocked and only failed selections expose retry/discard controls, while the existing expected-membership baseline prevents stale ownership overwrites. Other task content, schedules and sync schema v3 remain unchanged. Windows 0.6.134.

Top tabs support Ctrl+1–9 for positions 1–9, Ctrl+0 for 10 and Ctrl+Shift+1 for 11. Ctrl-drag reorders the same position list and saves it locally for the next launch; tooltips and numeric navigation follow the new order. Plain drags, cancelled gestures and drops outside do not reorder or open a page. Inputs, IME, dialogs and drafts block numeric navigation. Zoom reset is now Ctrl+Shift+0. No task or sync data is written. Windows 0.6.133.

The top bar now exposes all eleven workspace, tag and search destinations as direct icon buttons, with labels on hover/focus, selected-state highlighting and arrow/Home/End keyboard navigation. Theme and general settings remain only in the sidebar footer. Sidebar surfaces, text, highlights and focus rings again inherit each selected myth palette, replacing the fixed neutral overrides; toolbar and workspace use the same semantic roles. Classic appearance remains available. Windows 0.6.132.

Time Table now assigns an independent pastel identity to each project, separately from saved sidebar family/manual colors. A broad golden-angle hue sequence and six saturation/lightness profiles avoid repeating a small palette. Tasks in one project keep matching blocks/cards; light and dark surfaces use pale fills with dark ink and contrasting borders. Immutable creation/ID order includes archived and deleted project rows so renaming, sorting, color changes and archiving do not reshuffle existing identities. No database or sync metadata changes are needed for this view update.

Project colors now recognize shared name prefixes before underscores (and the existing slash/space family separators). Work/업무 uses blue, Personal/개인 orange, and PhD/study indigo; other names receive a deterministic palette color. Automatic colors are saved for existing uncolored active projects and new projects; explicit manual colors remain unchanged. Rename updates only automatic colors, and the color picker offers Automatic color by name. The existing project sortKey TEXT stores color mode alongside its preserved order, using the same transactional mutation/outbox; schema v3 is unchanged. Older binaries need the matching shared UI to interpret automatic color metadata.

Global Menu entries again show the original screen SVG icons beside their names, with aligned count badges and unchanged mouse/keyboard actions. Theme Settings shows the current myth emblem. Windows 0.6.129.

The current-theme emblem now sits immediately beside the Settings gear in the fixed sidebar footer. Hover reveals the current theme name; clicking opens theme-only settings. The top toolbar retains the global Menu. General settings and Ctrl+comma remain separate. Windows 0.6.127.

The project-only sidebar defaults to 280px (240–320px), with 44px rows, 12px color dots, 14px names and 12px counts. Its project list scrolls independently of the fixed header and sync/settings footer. Group/task trees and permanent manipulation icons are hidden. Right-click or Shift+F10 manages groups, renames, colors and orders projects; whole-row dragging and Alt+Up/Down retain manual ordering. Routines, attachments, tags, global search and workspace destinations are directly available in the top icon bar. Project search, name/manual ordering, group management and creation are icon-only controls beside the project heading. Project/group labels replace area/list labels in all four interface languages. See [requirements, screenshots, strings and validation](../docs/PROJECT_SIDEBAR_IMPLEMENTATION.md).

Project menus and the folder icon beside Projects → Manage projects and groups can archive a project as Legacy, including unfinished projects (0.6.142). Inbox and internal system projects cannot be archived. Legacy projects leave normal navigation, search, title directives and assignment pickers. The manager’s Legacy tab preserves task/list inspection, full activity history and Restore. Restoration keeps the original project ID and order. The state uses versioned metadata in the existing synced category sortKey TEXT field, retaining v3 protocol/schema compatibility and all child data. Updated clients must recognize this lifecycle; older clients may still display archived projects. Windows protects system projects and rejects legacy child writes transactionally, including Undo/Redo. Local pre-write validation errors do not block graceful app shutdown.

Time-block creation now uses a searchable area field. Click to browse all areas, or type part of a name and choose with arrows/Enter or the mouse. Pastel family colors and duplicate-name identity hints remain. Changing the area clears an incompatible list; reselecting the same area keeps its list. Existing ##area directives and new-area previews stay synchronized with the picker without changing tags, dates, deadlines or the 30-minute default.

The Activity History area field now searches area names as you type. Select with a click or arrow keys and Enter; Escape, Tab or an outside click cancels the search without changing the filter. All resets to every area. Matching ignores case and character-width differences. The existing journal, date/title filters and text exports are unchanged.

Activity History is available under Settings → History → Activity History, or an area’s ⋯ menu. It combines this device’s durable creation/edit/move/schedule/completion/Undo/Redo events with existing completion records. Filter by area, date or title; View Text, Copy and Save TXT include the full filtered result, beyond the first 100 screen rows. Files are saved uniquely under Slate-data/exports with UTF-8 BOM. Memo bodies, attachments and account settings are omitted. Exporting never changes task data or sync state. New journal effects capture names as they existed at the action; old journal names may fall back to current names. Unrecorded older edits cannot be reconstructed, and actual work duration is not measured. Detailed command history remains device-local; synced project completion records can also appear. Shared Mac source offers completion records only until its native bridge supports the journal/export methods.

Task detail ownership uses searchable area/list comboboxes. Selecting a result changes a project/group draft. Save commits the pair atomically; Cancel restores the saved pair. Changing projects clears an incompatible group only in the draft. Search typing/cancellation does not save, keyboard/IME input is supported, and failures retain both the saved ownership and the attempted choice for retry.

Product v2 adds area/list navigation, explicit ownership application, neutral matrix/quick classification and durable local command Undo/Redo. Existing data and Supabase v3 compatibility remain; server-atomic list movement, merging and transactional file references are gated. See [implementation and validation](../docs/PRODUCT_V2_IMPLEMENTATION.md).

Long matrix Unassigned queues scroll within the matrix height; on narrow windows the stacked queue remains compact.

Eisenhower cards show titles only; double-click or Enter/Space opens the shared editor. Empty-zone instructions, category/tag metadata and per-card selectors are removed. Inbox → Unassigned flattens unfinished Inbox tasks across sections/dates, with compact category targets for single/multiple task drops or selection plus click. Assigned tasks disappear immediately without leaving the queue; ordinary Inbox list/sections stay available.

The Eisenhower Matrix vertical axis uses upright vertical text without rotating the glyphs, so Korean labels are readable from top to bottom.

The A–Z icon beside Projects switches to alphabetical order; the adjacent line/arrow icon restores the saved manual view. Name view uses the existing locale-aware order (Korean 가나다, case-insensitive Latin and natural numbers) while preserving saved manual category ranks. Already sorted lists are a no-op; manual dragging remains available. Category IDs, names, task placement and sections are preserved.

Global Menu lists Time Table first, directly above Inbox; the sidebar contains projects only. The existing today/current-time navigation and startup behavior remain intact.

The sidebar footer is one compact row: two sync/local-save dots, the current-theme emblem and an icon-only Settings gear. Left is online sync and right is local storage: lime is ready, red is disconnected/failed, amber is processing or awaiting confirmation. Each dot exposes its state on hover/focus and to screen readers. Completed tasks, Trash and Recovery move to Settings → History with live counts and links to their existing views. Navigation/categories receive the reclaimed vertical space. An open task draft blocks History navigation to preserve unsaved text. Settings keeps its fixed position across all five tabs; theme preferences remain separate.

Eisenhower Matrix is a standalone global-menu destination immediately before Routines. Choose it to classify tasks; Routines contains routine management only. Existing task tags/classification remain unchanged.

Subtasks have compact up/down buttons and Ctrl+Up/Down reordering while editing. Ctrl+Shift+Up/Down remains supported; plain arrows still change the focused subtask. Boundary moves are disabled, archived tasks are read-only, and moving a row keeps its new-subtask draft attached without changing the text. Order, IDs, completed flags, memo, tags and parent dates/classification retain the existing notes/sync storage.

Task creation supports `#tags` and `##category`, with independent metadata, autocomplete, tag search and add/remove in task details. The global-menu Tags popup lists existing tags and four predefined urgency/importance tags without assigning them. The global-menu Eisenhower Matrix classifies unfinished tasks by dragging cards between four quadrants or Unassigned, preserving their ordinary category/section and schedule. A selector and common task editor remain available. Startup opens today’s Time Table; Ctrl+Shift+T returns there and scrolls to now. See [usage and storage](../docs/TAGS_PRIORITY.md).

Attachment paste fields use a cool blue fill, dashed border and paperclip icon. Checklist fields retain their rose fill, solid border and plus marker so the two entry points remain distinct in light and dark themes. Clipboard, keyboard and storage behavior is unchanged.

PDF attachments open in the same local preview dialog as images. Navigate pages, fit to the page/width, choose 50–300% zoom, select text and unlock password-protected files without saving the password. PDF.js, CMaps, standard fonts and image decoders are bundled; no document uploads, CDN, new credential, DB or sync schema are required.

Task details always show an Add attachment field while editable, even when empty. Focus it and paste copied images/documents; the blue paste field remains ready for the next paste. Multi-file batches stay ordered, existing 10 MB limits and read/save failures are visible, and memo/checklist content is preserved.

Image attachments now open an in-app preview from task details and Attachment Manager. Fit-to-window and actual-size scrolling preserve the original image; keyboard opening, Escape/backdrop/close dismissal and focus restoration keep the underlying task editor intact. Attachments remain in the existing local store.

D-Day Calendar now separates deadline chips from bounded weekly date spans. Each date shows at most two chips plus a full-date list; each week shows at most three spans plus a separate hidden-span list. Display modes, summary counts, a three-upcoming legend and a collapsible category rail preserve existing editing, completion and undo. See [UX requirements and validation](../docs/DDAY_CALENDAR_UX.md).

The refreshed workspace keeps the category → section hierarchy while making lists compact and navigation direct. Category pages show unfinished/overdue counts, completion progress and section jump buttons; the selected project exposes its groups in the main workspace and group manager. Thin section headings replace large blocks, and notes/checklist progress sit beside task dates. Timetable category colors use quieter fills with distinct colored edges. Existing shortcuts, manual ordering, completion undo and task data stay compatible.

This Windows release ports the Mac 0.9.21 installed baseline (`700625a`): compact task details/checklists, category ordering, D-Day calendar/creation, Recovery and resizable timetable lanes. SQLite/Supabase synchronization stays on schema version 3. The staged Sync v4 source on `main` is not installed by this release.

Google create/delete/incremental-reading methods are implemented in the Windows native bridge, matching the shared account UI. Existing iCal remains read-only. A Desktop OAuth configuration and Google authorization are required for live account editing; a source update alone does not establish a Google account connection.

React 19 + TypeScript + Vite UI, .NET Framework C# Windows host, WebView2, Windows SQLite. Internet is optional for local tasks; Supabase and Google Calendar are optional connections.

Google Calendar offers a read-only private iCal connection and optional bidirectional OAuth account mode. Account mode supports editing existing Google events and requires a Desktop OAuth client JSON plus Google authorization. Credentials stay encrypted on this device. See [first-time Google setup and platform contract](../docs/GOOGLE_CALENDAR.md).

## Build on Windows

Use a checkout in a regular folder on **C:** or **D:**. Install Node.js 22.13+ (baseline tested with Node 24), pnpm 11.19.0, .NET Framework 4.7.2+, and Microsoft Edge WebView2 Evergreen Runtime.

```powershell
cd Slate/windows
pnpm install --frozen-lockfile
pnpm test
pnpm run build
powershell -NoProfile -ExecutionPolicy Bypass -File tools/setup-webview2.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1 -OutputDirectory release
Copy-Item THIRD-PARTY-NOTICES.txt, 시작하기.txt release
.\release\Slate.exe
```

`build.ps1` uses the .NET Framework compiler at `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`. It embeds the Vite output and runs isolated native self-tests unless `-SkipTests` is supplied. The WebView2 SDK is downloaded from the official pinned NuGet URL; dependencies are not vendored.

`pnpm dev` only serves the UI. The real app requires a native bridge; a browser alone does not provide a working SQLite backend.

## Tests

`pnpm test` runs the TypeScript domain tests. `tests/sql-runtime` contains separate PostgreSQL/PGlite schema tests. Windows UI tests launch an EXE in an isolated test profile. They need Playwright (`pnpm add -D playwright` if not already available; commit a deliberate dependency update if retaining it), or an existing module path via `SLATE_PLAYWRIGHT_MODULE`.

```powershell
$env:SLATE_UI_RELEASE='release'
node tests/ui-timetable-list.mjs
node tests/ui-delete-undo.mjs
node tests/ui-task-drag.mjs
```

Run UI suites sequentially: they share port 19371. Some older standalone suites are historical and reference earlier release folders; the shared native harness and newer suites accept `SLATE_UI_RELEASE`. Test output is ignored by Git. Do not run tests against the real user data folder.

## Packaging and storage

`package-release.ps1 -SourceDirectory release -Name Slate-0.6.51-win-x64.zip` packs an explicit program-file allowlist. It rejects an existing ZIP rather than deleting it. The app's data/profile directory is separate from source; retain it when replacing program files. Credentials use Windows protection and should never be transferred as files to another computer.

See [features](../docs/FEATURES.md), [architecture](../docs/ARCHITECTURE.md) and `supabase/schema.sql`. Apply server migrations deliberately to an existing project, not automatically on app startup.

Validation for Windows 0.6.111: TypeScript, classic-script bundle parsing, 337 domain checks, 92 native checks and 32 isolated UI checks passed (11 tags/startup/shortcut, 8 matrix/library/routines, 8 attachment paste and 5 checklist shortcut). Light/dark/narrow screenshots were inspected. Only synthetic data was used; no Mac binary was built or installed.


## Preserved Windows upstream release notes

The PDF preview suite (`tests/ui-pdf-attachment-preview.mjs`) generates only synthetic PDFs through `tests/pdf-preview-fixtures.py`. Set `SLATE_PYTHON` to a Python installation with ReportLab, pypdf, Pillow and AES support. It covers Korean/CJK fonts, JPEG2000, encrypted and invalid documents, page/zoom/text selection, light/dark/narrow layouts, all languages, both preview entry points and restart preservation. Existing image-preview and attachment-paste suites remain regression checks.

Windows 0.6.109 validation: 325 domain checks, 92 isolated native checks, 9 PDF UI checks and 15 image/paste UI checks; TypeScript and classic-script bundle parsing pass. Synthetic profiles and document bytes stay under ignored test directories. The single embedded `app.js` grows to about 5.36 MB (2.53 MB gzip) to keep the worker, fonts/CMaps and decoders available offline. Only the current page is rendered; this is a viewer, with no PDF editing, forms or annotation actions. Mac source includes the matching content policy, but its binary was not built or installed on Windows.
