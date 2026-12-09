# Mac 0.9.42 calendar port

Mac 0.9.42 ports Windows 0.6.162–0.6.166 from Windows source `16ba464`. The integrated source is Mac 0.10.33 / shared UI 0.7.31. The installed release uses Sync v3 with keep-both conflict handling. [Development history](APP_DEVELOPMENT_HISTORY.md)

The port adds read-only events across timetable scopes, a sidebar refresh for all connected calendars, multiple private iCal feeds, per-calendar colors and visibility, and optional encrypted settings sharing. Server SQL and live Windows–Mac pairing are separate from this port. [Read-only behavior](GOOGLE_CALENDAR_READONLY.md) · [Sharing protocol](CALENDAR_SHARING.md)

## Platform differences at Windows 0.6.166

| Mac feature | Windows 0.6.166 release source |
| --- | --- |
| Command+Shift+C scheduled-date picker | No equivalent shortcut |
| Automatic day/night themes | Manual theme selection |
| Contrasting text selection in titles and memos | Earlier, lighter selection color |
| Moving selected tasks across groups | Keyboard batch movement within one group |
| Secondary theme bands for group headings | No secondary bands |

Mac Control-click opens details. Windows Ctrl-click selects multiple items. Mac Command+[ or Option+[ and Windows Alt+[ toggle the timetable panel. The [Windows 0.6.167 port](APP_DEVELOPMENT_HISTORY.md) tracks later Windows changes.

## Verification and installation

The integrated source passed 492 TypeScript tests, 66 native simulated Google read tests, 18 calendar connection/sharing tests, and 24 isolated browser scenarios. The release build passed 493 TypeScript tests and the same native calendar checks. The signed build's nonpersistent WKWebView also passed scheduled-date picker checks.

After local backup, Mac 0.9.42 was installed and restarted. The existing signature, frozen helper, calendar configuration, task data, and outbox were preserved. SQLite integrity and foreign-key checks passed, and pending task sync changes reached zero. The Windows PC's installed executable and live calendar pairing were outside this verification.
