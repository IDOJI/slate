# Windows and Mac synchronization

Slate commits task edits and outbox entries together in SQLite. It keeps changes queued until Supabase acknowledges them. Startup, focus, reconnect, and a 30-second poll trigger sync. A local edit schedules a push after about 0.9 seconds. The app must be running to exchange changes.

Sync covers projects, groups, tasks, notes and checklists, completion, schedules, deadlines, D-Days, routines, and Trash state. Display preferences, local attachments, and Google authorization stay on each device. Optional calendar settings sharing has its own SQL and protocol. [Calendar sharing](CALENDAR_SHARING.md)

## Connect to an existing project

1. Copy the project URL and public publishable or anon key from the current Slate connection. Use the existing project and Slate account on the second device.
2. On both devices, select **Sync now**. Check the last sync time, pending count, and errors.
3. With test data, create an item on Windows, complete it on Mac, and verify both directions. Check offline retry with a test account. Remove the test item through Slate when finished.

Slate detects changes to the account or project binding before uploading local data to another account. Keep RLS enabled and use public client keys only. Keep credentials and real task databases out of Git.

## Schema and release compatibility

| Client | Server requirement |
| --- | --- |
| Windows Sync v3 release branch and Mac 0.9.42 release | Version 3 from [schema.sql](../windows/supabase/schema.sql) |
| Integrated Sync v4 source | Version 4 after applying [sync-v4.sql](../windows/supabase/sync-v4.sql) |

For a new project, configure Supabase email/password authentication and apply the base schema. Review SQL and verify a usable backup before changing an existing project. The app does not deploy SQL.

To stage v4, apply the complete additive migration in one transaction after the base schema. An existing v3 project needs only the v4 migration. Reapply it if the base schema is reapplied later. Verify `select public.slate_schema_version();` returns 4, and check owner RLS and authenticated RPC privileges. Deploy compatible clients on both platforms before relying on v4 conflict protection. Test disjoint-field merge, same-field conflict, restart and resolution, completion, deletion, and retry against test data.

- Sync v3 release builds with keep-both handling preserve the server original and synchronize a separate local conflict copy. The preflight read can detect a divergent edit, but the gap between the read and write is not atomic. [Keep-both policy](SYNC_KEEP_BOTH.md)
- Sync v4 retains edit baselines, uses server-side three-way comparison, preserves non-overlapping edits, and surfaces overlapping edits or delete/edit collisions for resolution. Notes and checklists, scheduled dates and times, and deadline/D-Day each use grouped comparisons. Missing baselines require review. Durable mutation IDs make replay safe after a lost response. Incremental pulls resume from a cursor. Resolution rechecks changed rows and pulls again after pending writes clear.
- Journal and receipt retention is unchanged. Application version, server deployment, and actual installation on each device are recorded separately. [Development history](APP_DEVELOPMENT_HISTORY.md)

## Mac Keychain recovery

Denied Keychain access pauses network sync while retaining the local database and outbox. Use **Recheck access** in sync settings for a noninteractive retry. Use **Migrate existing sync login** in the native Slate menu only for an explicit migration. The helper copies `sync.config`, `sync.binding`, `sync.installation`, `sync.lastSyncedAt`, and `sync.session`, stops on the first error or cancellation, and preserves source entries. Google OAuth is separate.

After migration, explicitly recheck access and verify the connection, pending count, and restart. Continue using the same signed frozen helper. Do not copy tokens, delete Keychain entries, or grant all applications access. [Signing and Keychain](ARCHITECTURE.md#mac-signing-and-legacy-keychain-partitions)

## Verification

The [PGlite suites](../windows/tests/sql-runtime/README.md) exercise the schema and simulated devices offline. Native Windows tests include `tests/run-sync-offline.ps1` and isolated synthetic SQLite profiles. Mac verification separates mocked Keychain tests, signed helper checks, installation, and a live sync round trip. Offline results do not establish the state of a hosted project or installed app. See the [Mac installation record](MAC_UPDATE_20261119.md) and [Windows keep-both record](WINDOWS_SYNC_KEEP_BOTH.md).
