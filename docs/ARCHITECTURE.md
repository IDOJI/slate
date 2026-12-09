# Architecture and data compatibility

## Shared UI and native hosts

The React/TypeScript UI in `windows/src` runs in WebView2 on Windows and WKWebView on Mac. It exchanges requests `{id,method,args}` and responses `{id,result}` or `{id,error}` through the native bridge. Windows uses `window.chrome.webview`. Mac uses the WKWebView script message handler. The UI flushes pending saves after `app.closing` and signals `app.closeReady`.

| Component | Responsibility |
| --- | --- |
| `bridge.ts` | Native request/response transport |
| `domain.ts`, `taskSelection.ts`, `taskReorder.ts` | Task grouping, selection, and movement |
| `TimeTable.tsx`, `timetable.ts` | Date and time placement |
| `projectDeadlinesModel.ts` | Latest valid deadline per active project and shared countdown axis |
| `windows/native/Repository.cs` | SQLite validation, mutations, settings, backups, and outbox |
| `mac/native/SlateMac.m` | AppKit host, WKWebView bridge, and local persistence |
| `sync.ts`, `windows/supabase/` | Authentication, ordered exchange, and server schema |

Core bridge methods are `snapshot`, `mutation`, `sync.merge`, `sync.pending`, `sync.ack`, `settings.get`, `settings.set`, `metadata`, and `backup`. Preserve stable IDs, timestamps, parent ownership, `sortKey`, and deletion tombstones. Local mutations and outbox entries must commit together. Acknowledge only accepted writes. Routines and immutable project history use reserved records that ordinary queries exclude. Attachment data and interface preferences remain local. [Synchronization](SYNC.md)

## Sync v4 internals

`syncV4.ts`, Windows `SyncStore.cs`, and Mac `SlateSyncStore.h` add field-level merge and delta polling while keeping SQLite schema version 3. Local `sync_bases` stores pre-edit rows, and `sync_cache` keeps the cursor and conflicts. `sync.resolve` validates pending IDs, stores the resolution and acknowledgments atomically, creates a new mutation ID for a local choice, and resets the cursor to replay skipped rows.

Server revisions are allocated under a per-owner lock in commit order. `slate_pull_changes` returns bounded pages with required parent rows and tombstones. Persist decimal-string cursors only after native merge succeeds. V4 clients pause with their outboxes intact on a v3 server. [Deployment and verification](SYNC.md)

## Calendar integration

`calendarSharingModel.ts` and `calendarSharingCrypto.ts` implement portable merge and encryption. `calendarSharing.ts` uses an optional table separate from task sync. Native hosts validate account binding and source identity, then apply calendar preferences and baselines atomically. Windows protects private settings with DPAPI. Mac uses the frozen helper. [Sharing protocol](CALENDAR_SHARING.md)

Native dispatch rejects event writes before network or token refresh. OAuth and iCal use separate transports and caches. Validated Google palette values and per-feed iCal overrides affect local display. Menus open allowlisted source URLs and support keyboard focus. [Read-only Calendar](GOOGLE_CALENDAR_READONLY.md)

## Ordering and checklists

Project and Inbox task moves in supporting builds can cross an adjacent group in one mutation, including an empty or collapsed group. The planner preserves selected runs and hidden tasks. Date and search lists retain group-local sorting. Manual order mode is device-local under `slate.manualTaskGroups.v1`, keyed by `categoryId::sectionId`. Task sort keys use the existing SQLite and Supabase path.

Subtasks share the parent task's notes field. The codec appends the exact delimiter `\n\n<!-- slate-subtasks:v1 -->\n` and a JSON array of `{id,title,completed}`. Decode only valid suffixes and preserve invalid text. Existing clients must preserve this encoding. Notes and checklists share one conflict field. See `windows/src/subtasks.ts`.

## Mac signing and legacy Keychain partitions

A stable signing requirement and legacy Keychain partition trust are distinct. Apple's security service uses `teamid:` for qualifying certificates and can fall back to a build-specific `cdhash:`. A rebuild using a local certificate can therefore lose access despite a stable application identifier. [Apple's partition identity implementation](https://github.com/apple-oss-distributions/Security/blob/main/securityd/src/clientid.cpp#L176-L275)

The separately signed XPC bundle `com.idoji.slate.credentials.v1` is frozen and copied unchanged into ordinary app updates. Mismatched source, protocol, signature, or cache inputs stop the build. The helper checks the main app's signing identifier and leaf certificate, and the app pins the helper's code hash. Both check their peer before activation. The helper serializes access and accepts only its fixed allowlist. A JSON-null tombstone prevents a logged-out session from reviving. Malformed records or access denial block legacy fallback.

The Mac host writes allowlisted device and connection preferences to an owner-only `preferences.plist`. The session, private iCal data, and OAuth credentials stay in Keychain. Denied access pauses sync while leaving local tasks available. `settings.retrySecureAccess` is an explicit noninteractive retry. Only the native migration menu can request legacy Keychain interaction. The migration preserves originals, stops on cancellation or error, and skips completed keys when explicitly resumed. [Recovery procedure](SYNC.md#mac-keychain-recovery)

Historical mock-store, client, and signed ping-only checks exercised the helper boundary. Verification also confirmed Mac relaunch and restored account access after explicit migration. Live Windows–Mac exchange is a separate check. [Development history](APP_DEVELOPMENT_HISTORY.md)

[Earlier architecture and verification details](https://github.com/IDOJI/slate/blob/d8687d9be8233afeb614311fee45a7c9a2b267e3/docs/ARCHITECTURE.md)
