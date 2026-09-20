# Architecture and data compatibility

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
