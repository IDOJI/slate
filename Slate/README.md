# Slate

Developer: **Ido**.

Windows baseline: **0.6.58**, Mac release: **0.7.1**.

```
Slate/
  windows/  React/TypeScript UI + C# WebView2/SQLite host
  mac/      Objective-C/AppKit/WKWebView/SQLite Mac application
  docs/     Shared features, data contract and workflow
```

Start with [Windows build instructions](windows/README.md), [Mac build and sync instructions](mac/README.md), [interface languages](docs/LANGUAGES.md), and [feature contract](docs/FEATURES.md).

The shared React UI/domain/sync code currently lives in `windows/src`. The Mac build reuses it and supplies platform adapters for WKWebView, SQLite and Keychain. Keep both bridge transports working when editing shared source.

Use the same Supabase project and account on each device through app settings. No account credentials or production database are included here.
