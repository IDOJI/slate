# Slate on Windows

The Windows host uses C#, .NET Framework, WebView2, and SQLite. The shared React/TypeScript UI lives in [src/](src/). See the [development history](../docs/APP_DEVELOPMENT_HISTORY.md) for release and installation status.

Use the [Windows Sync v3 release branch](https://github.com/IDOJI/slate/tree/codex/windows-0.6.95) for the existing hosted v3 server. The integrated source on `main` stages Sync v4. Confirm the server version before deploying it. [Sync guide](../docs/SYNC.md)

## Build and run

Use an ordinary folder on C: or D:. Install Node.js 22.13 or later (Node 24 was used for validation), pnpm 11.19.0, .NET Framework 4.7.2 or later, and Microsoft Edge WebView2 Evergreen Runtime. Run from the repository root.

```powershell
cd windows
pnpm install --frozen-lockfile
pnpm test
pnpm run build
powershell -NoProfile -ExecutionPolicy Bypass -File tools/setup-webview2.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1 -OutputDirectory release
Copy-Item THIRD-PARTY-NOTICES.txt, 시작하기.txt release
.\release\Slate.exe
```

The setup script downloads the pinned WebView2 SDK from NuGet. The native build uses `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`, bundles the built UI, and runs isolated native self-tests by default. `pnpm dev` serves the UI. SQLite needs the native host.

## Tests and packaging

- `pnpm test` runs the TypeScript tests. The iCal suite assumes a Seoul local date for one fixture. On Linux, use `TZ=Asia/Seoul npm test`.
- The [SQL tests](tests/sql-runtime/README.md) exercise PostgreSQL migrations locally in PGlite.
- Windows UI tests need Playwright. Set `SLATE_PLAYWRIGHT_MODULE` to an existing Playwright module and `SLATE_UI_RELEASE` to the release directory. Run suites sequentially because they share port 19371. Some older tests name a historical build explicitly.
- The PDF UI suite uses synthetic files. Set `SLATE_PYTHON` to a Python installation with ReportLab, pypdf, Pillow, and AES support.

```powershell
$env:SLATE_UI_RELEASE='release'
node tests/ui-timetable-list.mjs
node tests/ui-delete-undo.mjs
node tests/ui-task-drag.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File package-release.ps1 -SourceDirectory release -Name Slate-win-x64.zip
```

Use isolated test profiles. Keep the adjacent `Slate-data` directory when replacing the program. The packaging script includes an allowlist of program files and requires a new ZIP name. [Windows path policy](../docs/DRIVE_PATHS.md)

[Google Calendar setup](../docs/GOOGLE_CALENDAR.md) · [Architecture](../docs/ARCHITECTURE.md) · [Features](../docs/FEATURES.md)
