# Mac port — Codex handoff

This folder is a starting specification, not a working Mac app. Windows 0.6.25 is the reference implementation. Implement the subtasks notes codec described in ../docs/ARCHITECTURE.md and windows/src/subtasks.ts to preserve checklist entries when editing memos. Honor the per-section manual task order described in the same architecture document.

On the Mac, clone IDOJI/slate, open its root in Codex, and use this prompt:

> Read AGENTS.md, Slate/docs/FEATURES.md, Slate/docs/ARCHITECTURE.md and Slate/windows/src/bridge.ts. Implement a native macOS Slate application in Slate/mac, reusing the Windows React/TypeScript UI and domain logic wherever practical. First propose and implement a small host adapter with snapshot/mutation/settings, then add SQLite outbox and existing Supabase synchronization. Preserve IDs, sort keys, soft deletion and reserved routine records. Keep Windows working. Verify on this Mac, document remaining differences, and commit/push tested changes. Do not include user data or credentials. Do not claim iPhone support until built and tested separately.

## Implementation order

Subtask keyboard parity (Windows 0.6.16): opening detail focuses the first existing checklist entry; Up/Down navigates entries, Ctrl+K toggles the focused entry without changing the parent. Map Command equivalents on Mac and preserve IME/text input behavior.

1. Inspect Windows bridge and repository methods; choose a Mac host (for example WKWebView + Swift) on the Mac after checking local toolchain availability. Do not pretend C# WebView2 can execute on macOS.
2. Implement bridge transport with correlated request IDs and explicit errors. Reuse `windows/src` via build configuration, or extract shared source while updating both builds together.
3. SQLite schema/migration/transactional outbox, atomic batch mutations, backup, device settings, native Keychain for auth tokens. Store under Application Support, outside the repository.
4. Supabase pull/ack/merge compatibility and offline retry. Test with separate accounts/data first; validate Windows↔Mac edits, completed items, trash, sections and routines.
5. Mac keyboard map: Command equivalents where appropriate, preserve text editing undo. Pointer drag, timetable resizing, D-Day, themes, holiday caching and date navigation.
6. Google OAuth with a Mac-appropriate redirect and Keychain; Windows DPAPI token files are not portable. Existing Google integration is optional and must not block local functionality.
7. App bundle build/signing instructions, regression checks and a platform parity checklist. iPhone needs a separate touch-oriented implementation and Apple build/signing workflow.

Review `windows/native/Repository.cs`, `windows/native/Sqlite.cs`, `windows/src/types.ts`, `windows/src/sync.ts`, `windows/src/routines.ts`, and `windows/supabase/schema.sql` as executable contracts. Preserve date-only strings and 30-digit decimal sort keys without converting them to floating point.
