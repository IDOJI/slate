# Slate

Windows baseline: **0.6.14**, imported 2026-09-20.

```
Slate/
  windows/  React/TypeScript UI + C# WebView2/SQLite host
  mac/      Mac port instructions (app not implemented yet)
  docs/     Shared features, data contract and workflow
```

Start with [Windows build instructions](windows/README.md), [Mac handoff](mac/README.md), and [feature contract](docs/FEATURES.md).

The current React UI/domain/sync code lives in `windows/src`. Reuse it for the Mac port instead of implementing a second incompatible task model. A shared package can be extracted in a later coordinated change. Do not move the Windows runtime to Mac unchanged: its WebView2 message transport, SQLite P/Invoke and Windows secret protection require platform adapters.

Use the same Supabase project and account on each device through app settings. No account credentials or production database are included here.
