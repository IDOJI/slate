# Optional PostgreSQL schema validation

This test-only folder uses PGlite 0.4.0 to execute the exact `supabase/schema.sql` and additive `supabase/sync-v4.sql`
in an in-memory PostgreSQL WASM engine. It does not connect to Supabase and is not
included in the Windows runtime. The fixture creates synthetic Auth roles,
`auth.users`, and `auth.uid()`; real hosted Auth/PostgREST behavior still needs a
separate two-device integration check.

From this directory, with Node and pnpm available:

```powershell
pnpm install --ignore-scripts
pnpm test
```

The suite checks schema application/reapplication, same-ID account isolation,
RLS, ownership spoof rejection, idempotent retries after later edits, server
timestamps, creation-date preservation, foreign keys, invalid input rollback,
anonymous/direct-write denial, and tombstone restoration. No persistent
database is created and no file cleanup is performed.

The v4 suites additionally exercise three-way field merges, explicit conflicts,
deletion/edit collisions, durable mutation receipts, incremental cursors and
the actual shared TypeScript client against two simulated devices. The client
suite uses the parent Windows project's installed `tsx` development dependency.
These are offline tests, not proof of a hosted migration or live Windows sync.

PGlite documentation: https://pglite.dev/docs/

The keep-both RPC additionally checks that disjoint concurrent edits return untouched whole versions rather than a field merge, that the original server row is unchanged, and that new-copy receipts retry without duplicates.
