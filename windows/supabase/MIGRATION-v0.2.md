# Historical migration to Slate v0.2

The v0.2 release added D-Day support to schema version 2. The current [schema.sql](schema.sql) has advanced beyond that version. Follow the [sync guide](../../docs/SYNC.md) for the server version required by your client.

The v0.2 deployment used the full, repeatable schema script in one transaction. It preserved tasks, categories, sections, row-level security, and mutation receipts.

- `tasks.dday_enabled` is `boolean NOT NULL DEFAULT false`. `slate_dday_requires_deadline` requires a deadline for an enabled D-Day.
- `slate_apply_change` stores and returns the boolean. If an older client omits it, a new item defaults to false and an existing item keeps its value. Removing the deadline alone from an enabled D-Day is rejected.
- The v0.2 client checks `slate_schema_version()` before writing and retains the outbox if the server version is incompatible.

The Windows SQLite upgrade from `PRAGMA user_version` 1 to 2 creates a consistent backup under `Slate-data/backups/` before changing the database. Older outbox payloads omit the missing field when sent so their mutation IDs retain the original payload hashes. The client refuses to open newer local schemas.
