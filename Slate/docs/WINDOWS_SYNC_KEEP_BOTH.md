# Windows keep-both policy — 0.6.161

The original Windows release branch (`codex/windows-0.6.95`) through 0.6.160 did not include the policy already present in shared main and installed Mac 0.9.37. Windows 0.6.161 now defaults to keeping both versions when its v3 preflight detects divergent pending local and newer server content. This release does not require staged Sync v4 or a hosted schema migration.

The server item retains its original ID/content. The Windows version becomes an ordinary synchronized item with a fresh ID and ` (충돌 사본)` appended to its title/name. Notes/checklists, schedules, D-Day, completion and Trash state are preserved. Both full original rows, including their original titles, timestamps and IDs, are also archived locally in `sync_preserved_conflicts`; original outbox history remains stored. Settings → Sync explains this fixed default.

The native transaction first validates every previewed outbox ID and latest payload. It then archives both originals, creates and enqueues copies, and retires only those original queue entries. Stale previews, invalid relationships, failed saves and colliding copy IDs roll back without retiring local edits. Retries and restarts do not generate another copy from already-retired entries. When a conflicting parent and child are copied together, the copied child's parent IDs follow the copied hierarchy.

Before first opening an existing v3 database without the archive table, Windows makes a consistent recovery backup through SQLite's backup API. It retains existing task IDs, command history, tokens/settings and queued changes. It does not introduce v4 tables or change DPAPI/account bindings. Old migration and command-journal backups remain preserved. Malformed, out-of-order or wrong-owner preflight data stops before any preservation or server write.

As on the deployed Mac v3 host, preflight is a read-before-write guard, not server-atomic conflict detection. A remote write racing after preflight is still a v3 protocol limitation. No automatic field merge or forced winner is added for detected conflicts.

Validation on the Mac build host: 424 TypeScript unit tests, type checking and production bundling passed. Fourteen checks executed the production C# keep-both and SQLite methods against isolated data, covering full originals, exact copy state, stale previews, rollback, retry, restart and upgrade backups. That portable runner adapts only the temporary fixture path guard, JSON shape and SQLite library loading; credential APIs throw instead of accessing real accounts. The unmodified Windows storage/test sources also compiled as C# 5 against Microsoft .NET Framework reference assemblies. This is not Windows/DPAPI/WebView2 runtime verification and does not install an executable on the owner's Windows computer.

## Windows verification and rollout

Use the normal Windows build/package flow to produce 0.6.161. `build.ps1` includes the new native tests automatically. Preserve the old executable, the existing `Slate-data` profile and the deployment's existing OAuth build configuration before replacing the app. A Git push updates source only; a running 0.6.160 executable retains the old behavior until rebuilt and replaced.

For the focused native fixture, run `tests/run-keep-both-offline.ps1` from a normal C: checkout. It compiles only the native storage code and synthetic assertions, requires no WebView2 SDK/account/network, and preserves all generated test artifacts. Never point it at the live profile.

For additional non-Windows verification, `tests/run-keep-both-portable.py /absolute/path/to/dotnet [net48-reference-directory]` uses an isolated .NET 8 SDK and system SQLite. The optional reference directory also compiles an unmodified Windows test executable without running it. SDK first-use certificate generation and telemetry are disabled. See Microsoft's [local SDK install options](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-install-script). No test artifacts, credentials, user databases or executable builds belong in Git.

Shared main was also checked after aligning the common C# implementation, preflight validation and regression fixtures: 473 TypeScript tests, type/web builds, 14 portable C#/SQLite checks and Windows-target C# 5 compilation passed. The integrated v4 protocol flag remains 4; the Windows release host flag remains 3. These source-only shared updates do not replace installed Mac 0.9.37.
