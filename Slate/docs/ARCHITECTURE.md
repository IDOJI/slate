# Architecture and data compatibility

## Mac workspace parity on Windows (0.6.167)

The Windows release imports reviewed shared UI changes from upstream `db0813e` while retaining the deployed native Sync v3 keep-both host. Staged Sync v4 host/server activation is not part of this port. `taskReorder.ts` plans atomic moves for selected runs across section boundaries; the UI evaluates the latest visible snapshot, records manual ordering after a successful mutation and expands destination sections. Existing operation history supplies undo/redo.

`TaskDatePicker.tsx` and `taskDatePickerModel.ts` provide the scheduled-date dialog. Windows Ctrl+Shift+C and Mac Command+Shift+C are separate bindings. Saving checks the original scheduled date and spreads the latest task through the existing mutation/outbox path, preserving unrelated fields. `themeSchedule.ts` adds a validated, queued device-local preference at `ui.themeSchedule` without changing `ui.theme` or the task schema. Day/night boundaries use the local clock, refresh every 30 seconds and on focus/visibility/wake, and participate in the native save-and-quit flush. A downstream Mac host reusing the new schedule controller must allowlist this preference key. [Scope and Windows evidence](WINDOWS_MAC_PORT_20261123.md).

## Optional calendar configuration sharing (Windows 0.6.166)

`calendarSharingModel.ts` and `calendarSharingCrypto.ts` define the portable document/merge and AES-GCM contract; `calendarSharing.ts` handles a separate, optional `slate_calendar_devices` table. Task schema v3, outbox and conflict handling are preserved. `GoogleCalendarSharing.cs` validates the authenticated project/user binding and native source identities, then applies settings and the merge baseline in one encrypted transaction with a fingerprint compare-and-swap. No OAuth grants or downloaded calendar contents enter the network document. Automatic sharing failures are recorded separately and cannot turn a successful task sync into a task-sync failure. The feature starts disabled. [Protocol, optional SQL and Mac implementation constraints](CALENDAR_SHARING.md).

## Google event presentation (Windows 0.6.165)

The native read-only API requests calendar `summaryOverride`, RGB/palette fields and event `colorId`, and exposes GET `google.colors`. The hook caches the provider palette by connection identity, reloading it on forced sync. Calendar RGB supersedes its palette index; event color supersedes calendar color. Missing/invalid colors use a stable ID-derived fallback. Only validated hex values enter CSS; block text chooses a foreground with WCAG 4.5 contrast in either theme. Optional palette read failure leaves calendar colors usable.

iCal projection returns root `COLOR`/`X-APPLE-CALENDAR-COLOR` and event `COLOR`/`URL` when supplied. No absent Google color is inferred as an exact match. Per-feed display overrides use `google.calendarColors`, serialized on the existing settings queue and committed to React only after persistence succeeds. Reset removes only the override entry. Colors change only Slate's display; source feeds and Google events are unaffected. Starting with 0.6.166, opted-in calendar sharing also exchanges these overrides. Task data, outbox and Supabase v3 are unaffected.

Timed and all-day blocks share the read-only portal context menu. Calendar names are rendered as text, with `summaryOverride` honored. Original links still pass the existing Google HTTPS allowlist; absent/unsafe links open the selected day. Right-click/ContextMenu/Shift+F10 open the menu, Escape restores the anchor, and outside pointer, scroll, resize, date/scope or event replacement dismisses it. Mac ports must preserve these color priorities, source limitations and keyboard/read-only contracts.

## Multiple Google calendar sources (Windows 0.6.164)

The legacy `google.ical` record is read in place, retaining its URL-derived identity. Additional feeds use the encrypted `google.ical.sources` index and individual `google.ical.source.<id>` settings; source cache/index updates share a native transaction. Failed downloads or saves do not replace existing registrations. Generic WebView settings reads/writes block this entire private namespace. The additive connection command accepts an optional display name, deduplicates stable URL identities, and individual disconnects affect only the requested feed.

Explicit additions enable mixed source routing while preserving the current OAuth mode/configuration. Calendar metadata identifies `ical` versus `oauth`; each request uses its own transport/cache, and incremental OAuth requests are never sent for an iCal source. Visibility preferences apply to both sources; newly added feeds are included without changing earlier selections. One OAuth account plus multiple private feeds (including addresses from other accounts) is supported; multiple concurrent OAuth account sessions are not introduced. Mac ports must preserve these identities, privacy and additive semantics. Task data, Supabase schema v3 and keep-both policy are unchanged.

## Sidebar Google Calendar refresh (Windows 0.6.163)

The global sidebar calls the Google hook's guarded `refreshAll`, which shares one in-flight request and forces every readable connected calendar's change feed/date projection to reload. Availability-only calendars are excluded; only selected calendars enter the visible projection. Per-calendar failures do not prevent later reads, and failed batches retain the previous display. Automatic polling/focus refresh yields to a manual batch. Feedback is separate from Supabase/local-save indicators. The existing OAuth/iCal read-only boundary and task/outbox schemas are unchanged. Mac ports must retain these scope, selection and feedback rules.

## Google Calendar read-only boundary (Windows 0.6.162)

Google event projection is independent of the timetable's task project scope. The hook normalizes even older host capabilities to read-only; the timetable exposes source-opening actions instead of mutation gestures. The native Google dispatcher rejects all four event write methods before any API/token refresh request. New OAuth grants use event read-only scopes; versioned previous write grants remain usable for reads without forced reconnection. The existing v3 task schema and sync/keep-both policy are unchanged. [Full contract and Mac porting requirements](GOOGLE_CALENDAR_READONLY.md).

## Timetable carry-over access (Windows 0.6.160)

The toolbar and the timetable-local Ctrl+Shift+B handler call the same guarded carry-over operation. The shortcut is ignored for text controls, dialogs, menus, IME and repeats. Its eligible tasks are still derived from the current scope and revalidated by the existing latest-snapshot atomic mutation. The button and status are independent of the task-panel filter and collapsed state.

## New groups in time-block drafts (Windows 0.6.159)

The shared searchable picker offers an optional create action. The time-block draft stores a proposed group name and its effective project identity, without writing until submission. The queued mutation reparses the latest project, validates or reuses a matching live group, and plans any new project, group and task in parent-first order in a single mutation. Project changes discard an incompatible pending group; a synced project matching a new-project preview retains it. Duplicate/deleted group names and failures preserve the draft. No schema or sync changes.

## Compact sidebar D-Days (Windows 0.6.158)

The existing filtered D-Day section remains mounted when the project sidebar is collapsed; CSS adapts it to the 64px rail. Accessible button text and native full-title hover remain available even when the visible title is truncated. There is no visual section heading. The stored sidebar state and Work scope remain unchanged.

## Important D-Days (Windows 0.6.157)

Task row stars update the existing priority notes envelope through the queued latest-snapshot priority mutation, preserving urgency and other task fields. The sidebar derives its unfinished, valid deadline list from live D-Day tasks and priority state, ordered by date. The Work timetable scope also filters the sidebar; clicking a deadline opens its details in the D-Day view. Existing task data and synchronization schema remain compatible.

## Timetable Non-work scope (Windows 0.6.156)

The existing stored personal scope value now selects the complement of the 업무/work category family among live categories. Shared category and task filtering applies to timetable blocks, planning lists, carry-over and creation visibility; deleted or missing parents remain excluded. New blocks continue to prefer an explicit personal-family project and otherwise use Inbox. The All and Work scopes and external Google calendar visibility are unchanged.

## Searchable time-block groups (Windows 0.6.155)

TimeBlockClassification supplies the shared SearchableOrganizationField with only active sections in the effective project and an empty-ID option for no group. It retains stable section IDs and the existing project-change clearing rules. New-project previews cannot select existing groups. No schema or sync change is needed.

## Inline project title rename (Windows 0.6.154)

`ProjectTitle` owns the edit draft and pending guard. The page heading activates it on double-click or keyboard activation; blur and Enter submit, while Escape cancels. The app validates names and compares the starting project name with the latest snapshot within the existing queued mutation. Failed writes retain the draft and show the error. Existing project identity, task ownership, sync schema and independent rename menus remain unchanged.

## Timetable creation visibility and Enter (Windows 0.6.153)

The app owns the device-local timetable scope so all creation entry points use the same `timetableCreationCategory` default as the rendered filter. `TimeBlockClassification` previews incompatible ownership and offers an explicit All action; successful hidden saves report their status without revealing other tasks. `QuickTaskInput.enterSubmits` is enabled only for the time-block dialog: Enter submits the parsed text, Tab applies autocomplete, and existing ordinary/inline editor behavior and IME guards remain. The current snapshot validates project availability inside the queued atomic mutation. Creation stays in Time Table, adopts the saved scheduled date and sends a one-shot reveal request; the timetable scrolls/focuses the saved block after the date reset and consumes the request. This does not alter later drag/resize scroll behavior. Pending submissions keep their draft through Escape/close attempts; failures retain the title for retry. No data migration or sync changes.

## Timetable automatic carry-over (Windows 0.6.152)

`tasksForCarryOverPlacement` selects unfinished carry-over tasks with a past scheduled date and a valid stored time range. `TimeTable` supplies the visible eligible ID set and current All/Work/Personal scope to the parent; a shared in-flight promise and UI ref prevent duplicate requests. Inside the mutation queue, the parent recomputes scope against current data and `planCarryOverToToday` revalidates completion, placement and active project/list ownership. It changes only `scheduledDate` and `updatedAt`, preserving stored times even for overlaps. One mutation/outbox transaction retains Windows operation Undo/Redo. Failed saves leave candidates available for retry; success shows the actual count and moves the viewed date to today. No task creation, schema migration or external calendar calls are part of this action.

## D-Day shortcuts (Windows 0.6.151)

The global input-guarded handler routes Ctrl/Cmd+Shift+D to the existing D-Day navigation action. Ctrl/Cmd+D on a selected task in ordinary views queues `ddayTogglePatch` against the latest task snapshot and records the existing D-Day undo history. It retains an explicit deadline or uses the scheduled date/today when enabling. Physical KeyD, repeat/IME/modifier guards and the D-Day view's confirmation-based removal remain. This supersedes the 0.6.148 shortcut binding; no schema/sync changes.

## D-Day project selection (Windows 0.6.150)

`DdayCreateInput` uses the shared accessible `SearchableOrganizationField` to choose from active, non-Legacy project IDs. The existing D-Day creation context supplies the current tab/Inbox default. When a project is chosen explicitly, `ddayTitleWithoutCategory` removes only parsed category directives to keep the displayed selector and `prepareQuickTask` destination consistent while preserving other title metadata. Later category directives retain their existing behavior and appear as the current selector value. `ddayCreationError` checks the effective project both before submitting and within the queued mutation against the latest snapshot. The selected project, title and date remain in the draft until successful creation; stored task schema and sync v3 are unchanged.

## Time Table visibility (Windows 0.6.149)

`timetableScope` classifies current project names with the existing normalized `categoryFamilyKey`; only explicit 업무/work or 개인/personal families match, and unknown, Inbox and deleted projects are excluded from filtered views. `TimeTable` applies the resulting task set before day/block, unplaced and carry-over partitioning. Unclassified external Google events and their toolbar render only under All. Switching scope cancels gestures, clears selection/detail and persists a validated `slate.timetable.scope.v1` device-local preference. Storage failure leaves the current session filtered and reports that All will be used next time. This is display state only: no task/ownership mutations, database migration or sync protocol changes.

## D-Day navigation shortcut (Windows 0.6.148; superseded by 0.6.151)

The global key handler recognizes Ctrl/Cmd+D by physical KeyD or Latin key value after input/draft/modal guards and before view-specific early returns and selected-task lookup. It calls the existing `navigate('dday')` action; it no longer calls the registration mutation. Repeat events and an already open D-Day page leave its current state intact. `ddayDisplay` stays independent of navigation, so the saved timeline/calendar choice is retained. Existing flag/detail controls still use `ddayTogglePatch`. No task writes, persisted shortcut settings or sync changes are introduced.

## Task row context details (Windows 0.6.147)

Shared `taskRow` context handlers now route all list views to `openTaskRowDetail`, including project `category:` views that previously returned without handling the event. The route commits any current inline title edit through `closeInline` and opens only after successful persistence; the existing `openTaskDetail` action can preserve the creation draft. Row keyboard context events and context actions on the globally selected task use the same route. The detail component and its editing/read-only rules are reused; opening only updates selection/panel state and does not create a task mutation. D-Day ellipsis management and calendar/Time Table callbacks retain their existing behavior. No notes, database or sync changes.

## Clickable memo URLs (Windows 0.6.146)

`MemoEditor` wraps the existing controlled plain-text textarea and reuses `subtaskLinks` to render escaped React text/anchors in a non-editing mirror. It never serializes rich text or rewrites URLs in the memo. Ordinary pointer events reach the textarea; anchors alone intercept clicks and call the existing `shell.openUrl` bridge, with a local error/retry path. During editing the mirror is visually hidden, while Tab can focus/reveal anchors. Resize observation copies textarea typography and content width; both scroll directions stay synchronized, including native focus scroll to an offscreen link. Memo file paste is forwarded to the existing attachment handler. Notes codec, expected-notes saves, metadata, native URL validation and sync v3 are unchanged; no Mac build/install was performed.

## Fixed bottom checklist entry (Windows 0.6.145)

`TaskNotesEditor` renders one composer after the mapped checklist rows. The row-relative `insertAt` state and reorder anchor are removed: stored rows can move without relocating/remounting the composer. New-entry Enter/Ctrl+N/blur and composer paste append to the latest list length; Enter/Ctrl+N on existing rows only focus the bottom composer. Existing-row multiline paste retains its explicit edit location. Reordering preserves the current composer draft/caret, and empty Up/Backspace uses the latest final stored item. This supersedes the 0.6.144 relative-entry behavior, without changing the notes codec, parent fields or synchronization protocol.

## Inline subtask entry (Windows 0.6.144)

`TaskNotesEditor` renders each title with a borderless auto-height textarea; a width observer reflows wrapped text after resizing. New-entry text is kept in a synchronous ref as well as React state so blur during a composer DOM move cannot save it twice. Enter/Ctrl+N save and restore focus to the next composer; blur commits a nonempty draft without moving focus; Escape/empty Enter exit and empty Backspace returns to the previous item. Multiline paste validates the complete insertion with `insertChecklistItems` before one save, preserving existing row IDs/completion and all notes metadata. The limit remains 100 items/500 characters per title, without silent truncation. Existing optimistic save/retry and expected-notes conflict handling remain in place. Stored `slate-subtasks:v1`, parent task fields and Supabase v3 are unchanged; this Windows release does not build or install Mac binaries.

## Continuous D-Day Calendar (Windows 0.6.143)

`ddayCalendarWeekLayout` supplies consecutive Monday-first weeks across month/year boundaries without duplicate dates; the legacy month-layout wrapper reuses it. Initial focus chooses the selected valid reference, nearest upcoming deadline, latest past deadline or today. `DdayCalendar` uses a local 26-week window, adds 12 weeks near either edge and caps the rendered window at 78 weeks. A date/pixel anchor restored in a layout effect prevents jumps during prepending/trimming; browser scroll anchoring is disabled for this container. Scroll updates the existing parent month state without triggering navigation back to the start. Explicit arrows/Today/legend/filter navigation resets to an appropriate week. Weekday headings are sticky and first-of-month labels identify boundaries. This viewer state creates no task mutations, settings migration, schema changes or network writes. Mac may reuse the view, but no Mac build/install was performed for this Windows release.

## Mac host (0.9.1)

Mac reuses Windows 0.6.59 React/TypeScript, including the notes/checklist codec and existing Supabase engine. AppKit/WKWebView supplies the correlated reply bridge; SQLite preserves the transactional outbox. Source lives in mac/native/SlateMac.m with the settings boundary in mac/native/SlateSettings.h. mac/build-app.sh requires a stable `SLATE_SIGNING_IDENTITY` and its certificate fingerprint for installable app bundles; ad-hoc signing is not accepted for credential-helper deployment. A stable identity does not automatically inherit legacy ad-hoc Keychain trust. Command+Q waits for local UI writes before closing. Command+comma opens settings, and standard responder-chain clipboard editing remains available. Windows WebView2 transport remains intact. The immutable project completion/reopening records use reserved category `slate_history_v1`, existing task rows and the same atomic mutation/outbox transaction; ordinary lists filter these metadata rows.

Mac settings use an exact allowlist: `ui.theme`, `ui.language`, `ui.zoom`, `ui.completedDisplay`, `google.calendarId`, `google.connectionMode`, `sync.config`, `sync.binding`, `sync.installation` and `sync.lastSyncedAt` are atomically persisted in owner-only (`0600`) `preferences.plist`. `sync.session`, private `google.ical` data and `google.oauth.v1` remain in Keychain behind the credential broker; unknown broker keys are rejected. Legacy migration retains original items. Unreadable display preferences may use defaults without overwriting legacy entries; unreadable ownership/connection metadata fails closed instead of enabling a new account to upload existing tasks.

Normal Keychain operations disable legacy process-wide interaction with `SecKeychainSetUserInteractionAllowed(false)` before access and carry `kSecUseAuthenticationUIFail`. Denials are sticky; the shared sync engine pauses initialization, polling and account changes until the explicit `settings.retrySecureAccess` action clears the retry guard. That action remains noninteractive. The separate native-menu migration is the only interactive legacy-read path, as described below. Local task persistence remains available. No migration deletes old Keychain entries, grants unrelated/all applications access or falls back to plaintext credentials. An explicit user approval may authorize the Slate helper itself. Injectable native tests cover this boundary without touching the real Keychain; shared sync tests cover the paused state and controlled retry.

See [online sync setup and verification](SYNC.md). Live server/account connection is a separate deployment step, not implied by a source upload or passing mock tests. Themes, manual mode flags and local attachments are device-local. Mac's `SlateIcal.h` implements asynchronous bounded private Google iCal download/caching; `SlateGoogle.h` provides desktop loopback OAuth, bidirectional native API editing and explicit idempotent event creation on Mac 0.9.0. OAuth client/tokens are stored in one private Keychain item, never returned through the generic settings bridge. Each device requires its own Google consent. This does not automatically link a copied Slate task to its Google original.

## Mac signing and legacy Keychain partitions

A fixed local self-signed certificate can preserve the designated requirement, but not the legacy Keychain partition identity across changed builds. Apple's securityd uses `teamid:` for qualifying Apple-issued developer certificates and falls back to `cdhash:` for other signed code. Therefore GUI decrypt trusted-app approval and partition authorization are distinct checks. See [Apple's partition identity implementation](https://github.com/apple-oss-distributions/Security/blob/main/securityd/src/clientid.cpp#L176-L275).

The pre-migration 2026-10-08 audit found old-build-only partition lists on all five legacy Slate sync items. Saved decrypt trusted-app additions applied to only two of those items: `sync.config` and `sync.installation`. This did not restore online access. Authorizing another changing main-app partition alone would not preserve access after a locally self-signed rebuild.

Mac 0.9.1 implements the fixed-helper design in `SlateCredentialService.m`, `SlateCredentialStore.h`, `SlateCredentialProtocol.h` and the native client adapter. The separately signed XPC bundle `com.idoji.slate.credentials.v1` is frozen in the build cache and copied unchanged into future main-app builds. It is not rebuilt or deep-resigned during ordinary app updates. Source/protocol/signing inputs and the cached artifact must match; a mismatch stops the build and requires a deliberate helper-version migration. Apple-issued Team ID distribution remains a separate, unimplemented alternative. The 86 mock-store checks, 264 client checks and four signed ping-only peer probes pass. Two main-app builds with different code hashes retain identical helper code/content hashes and successful ping communication. Those probes do not read actual Keychain credentials. Installed 0.9.1 starts without automatic authentication UI, renders under its CSP and preserves the local database. Separately, native-menu migration completed; an explicit access recheck restored the existing Supabase account, updated the sync timestamp and reached zero pending changes. Command+Q terminated both app and helper; relaunch preserved the existing login and automatic sync, with zero pending changes and a newer sync timestamp. No password UI was observed during relaunch, and Command+comma opened settings. Live exchange with the installed Windows app remains unverified. The number of system approval dialogs during migration was not verified.

The service accepts only the expected main-app signing identifier and exact leaf certificate; the client pins the service's exact code hash. Both directions use an XPC peer code-signing requirement before activation. The helper joins the user's security session and serializes every normal operation and migration through one queue. No caller-supplied Keychain service, arbitrary query, path or ACL is accepted. Per-key versioned JSON envelopes are encrypted in the new Keychain service. A JSON-null tombstone prevents an explicit logout from reviving an older credential; malformed data and access denial also prohibit legacy fallback. Only a genuinely absent new item may consult the old service, and the old item is retained.

Interactive recovery is exposed only through the native Slate menu and confirmation, never through the web bridge, startup, a timer or the noninteractive retry button. Its fixed order is `sync.config`, `sync.binding`, `sync.installation`, `sync.lastSyncedAt`, then `sync.session`. The first cancellation or error stops the pass; completed destination items are skipped on explicit resumption. A scoped legacy read alone may enable authentication UI, and a `finally` restores the noninteractive policy before further operations. The user then explicitly rechecks access in sync settings. Existing Google credentials are not part of this five-key recovery. Tests, installed-app migration and actual Windows/Mac exchange must be reported separately.

## Category manual ordering (Windows 0.6.23)

Category sections normally use completed/deadline/title order. On the first Ctrl+Up/Down move, the Windows client assigns numeric `Task.sortKey` values to the section in the resulting visible order, in one atomic task mutation. Later moves swap neighboring keys, leaving task fields and other sections unchanged. The set of sections in manual mode is saved in WebView localStorage under `slate.manualTaskGroups.v1`; the flag is device-local, while task sort keys use the existing SQLite/Supabase synchronization path. A Mac port should store and honor the same per-section manual mode or introduce a synchronized section setting before claiming identical cross-device ordering. The mode key is `categoryId::sectionId` (`none` for tasks outside sections).

## Subtasks (Windows 0.6.12)

Task detail (Ctrl+Enter) provides add, rename, complete/uncomplete and remove checklist actions. Parent completion is independent. Subtasks travel with the parent through moves, trash/restore and sync.

Subtasks use the existing Task.notes field: unchanged memo text, then the exact delimiter `\n\n<!-- slate-subtasks:v1 -->\n`, then a JSON array of `{id:string,title:string,completed:boolean}`. See windows/src/subtasks.ts. Only decode a valid suffix; invalid suffixes remain memo text. No subtasks means memo text only. No server migration is required. Older clients display the suffix as text and must preserve it. Mac must implement this codec before editing checklist-containing notes. Updates follow existing whole-task notes conflict semantics, not per-subtask merging. The UI allows 100 entries per parent and 500 characters per title. These are checklist steps without independent dates/categories.

- `windows/src/main.tsx`: views, task selection and commands.
- `domain.ts`, `taskSelection.ts`, `quickTask.ts`: sorting, grouping, movement and quick-entry rules.
- `TimeTable.tsx`, `timetable.ts`: date-specific placement and 15-minute interactions.
- `bridge.ts`: request `{id,method,args}` / response `{id,result}` or `{id,error}`. Current transport is `window.chrome.webview`. Native close emits `app.closing`, UI flushes saves before `app.closeReady`.
- `native/Repository.cs`: authoritative SQLite validation, mutations, metadata, settings, backup and synchronization outbox.
- `src/sync.ts`: Supabase authentication and ordered entity exchange; `supabase/schema.sql` defines server tables and per-user RLS.

Main native methods: snapshot, mutation, sync.merge, sync.pending, sync.ack, settings.get, settings.set, metadata, backup. See the actual switch in Repository.cs for exact parameters. Additional `google.*` methods are handled in GoogleCalendar.cs; zoom and close messages are handled in Program.cs.

Entities: categories, sections and tasks. All have stable string IDs, string sortKey, createdAt/updatedAt and nullable deletedAt. Section has categoryId/name. Task has categoryId, nullable sectionId, title/notes, scheduledDate, optional start/end minute, deadlineDate, ddayEnabled and completedAt. See types.ts and validation before porting.

Keep local mutations and outbox insertion in the same transaction. Preserve UUIDs across devices. Use soft deletion, not physical row removal. Do not acknowledge pending operations until accepted by the server. Reuse the existing conflict/merge rules rather than substituting last-write rules without reviewing sync.ts and its tests.

Routines are represented using reserved category/task records and filtered out of ordinary lists by regularData. A Mac app must understand those records before connecting to the user's live account. Completion/deletion undo history is session-local, not synchronized. Themes and UI preferences are device-local.

Public Korean holiday data is supplied by hyunbinseo/holidays-kr (MIT), bundled for offline use and refreshed via HTTPS. It is separate from private task synchronization. Respect included notices and cached-data/unavailable-year indicators.
