# Optional PostgreSQL schema validation

This test-only folder uses PGlite 0.4.0 to execute the exact `supabase/schema.sql`
in an in-memory PostgreSQL WASM engine. It does not connect to Supabase and is not
included in the Windows runtime. The fixture creates synthetic Auth roles,
`auth.users`, and `auth.uid()`; real hosted Auth/PostgREST behavior still needs a
separate two-device integration check.

From this directory, with Node and pnpm available:

```powershell
pnpm install --ignore-scripts
node --test schema.test.mjs
```

The suite checks schema application/reapplication, same-ID account isolation,
RLS, ownership spoof rejection, idempotent retries after later edits, server
timestamps, creation-date preservation, foreign keys, invalid input rollback,
anonymous/direct-write denial, and tombstone restoration. No persistent
database is created and no file cleanup is performed.

PGlite documentation: https://pglite.dev/docs/
