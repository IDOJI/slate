# Mac and Windows source merge — 2026-10-31

This merge joins GitHub main `b084b98` and the latest Windows branch `codex/windows-0.6.95` at `50ee865` (0.6.155), incorporating the Mac source changes through local commit `60d1ce1`.

All Windows Slate paths were compared by Git blob SHA. Shared differences retain Mac multiselection/reordering, Command-[, readable section bands, bundled PDF compatibility, translations and additive staged Sync v4 support. Windows-specific Google Calendar documentation and PDF validation notes are preserved. Other repository projects are unchanged from GitHub main.

## Branches

- `main`: integrated Mac 0.10.24 / shared UI 0.7.21; Sync v4 remains staged and requires its separate migration before deployment.
- `mac/installed-0.9.34`: Mac 0.9.34 / Windows UI 0.6.155 source using existing Sync v3.
- `codex/windows-0.6.95`: original Windows 0.6.155 branch, unchanged by this merge.

The upload contains application source, design documentation and synthetic tests. Databases, credentials, OAuth configuration, personal operational records, dependencies and executable builds are excluded.

## Validation

Integrated source passes 456 unit tests, type checking, production bundling and native synthetic tests. Installed-source 0.9.34 passes 450 unit tests and WKWebView Command-[ protection checks. The Mac and Windows deployment protocols remain explicitly documented; this merge does not run a server migration.
