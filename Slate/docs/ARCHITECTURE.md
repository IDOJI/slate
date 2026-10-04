# Architecture and data compatibility

## Mac host (0.7.1)

Mac reuses Windows 0.6.25 React/TypeScript, including the notes/checklist codec and existing Supabase engine. AppKit/WKWebView supplies the correlated reply bridge; SQLite preserves the transactional outbox; Keychain stores settings and sessions. Source lives in mac/native/SlateMac.m; mac/build-app.sh creates an ad-hoc signed app bundle. Command+Q waits for local UI writes before closing. Windows WebView2 transport remains intact.

See [online sync setup and verification](SYNC.md). Live server/account connection is a separate deployment step, not implied by a source upload or passing mock tests. Themes, manual mode flags and local attachments are device-local; Google Calendar is Windows-only.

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
