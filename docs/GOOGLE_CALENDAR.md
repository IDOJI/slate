# Google Calendar setup and development

The current Windows and Mac release lines display Google Calendar events in read-only mode. Use **Settings → Calendar** to connect a private iCal feed or authorize a Google account. [Read-only behavior](GOOGLE_CALENDAR_READONLY.md)

## Connect a private iCal calendar

In Google Calendar settings, select the calendar and copy the secret address in iCal format under **Integrate calendar**. In Slate, add a calendar and paste the address. Keep private feeds confidential and reset the address in Google if it was exposed. [Google iCal help](https://support.google.com/calendar/answer/37648)

The native host accepts private HTTPS Google Calendar iCal feeds on `calendar.google.com`, blocks redirects, and caps responses at 8 MiB with a 20-second timeout. Windows protects the settings and cache with DPAPI. Mac uses the frozen helper's `google.ical` Keychain entry. The shared ICS parser handles recurrence and time zones. Private URLs stay out of ordinary settings responses and task sync.

## Configure OAuth for a developer build

Enable the Google Calendar API for your Google Cloud project, configure the consent screen, and create a **Desktop app** OAuth client. Add test users if the consent screen is in testing. Keep the downloaded Desktop client JSON outside the checkout. These settings are supplied separately from the Slate Supabase configuration.

```sh
SLATE_GOOGLE_OAUTH_JSON=/absolute/private/path/desktop-oauth.json \
SLATE_SIGNING_IDENTITY=YOUR_CERTIFICATE_SHA1 zsh mac/build-app.sh
```

```powershell
.\windows\build.ps1 -GoogleOAuthJson C:\Private\desktop-oauth.json
```

Both builds accept `SLATE_GOOGLE_OAUTH_JSON`. Developer settings can expose local configuration when launched with `SLATE_DEVELOPER_SETTINGS=1`. The packaged Mac configuration is `Resources/GoogleOAuth.json`, and Windows uses the `Slate.GoogleOAuth` manifest resource. The native host uses the system browser, a random loopback port, PKCE S256, and state validation. Google testing-mode refresh tokens can expire and require reconnection. [Installed-app OAuth](https://developers.google.com/identity/protocols/oauth2/native-app)

## Incremental reads and credential storage

- `google.changes` uses an unexpanded change feed with `singleEvents=false` and `showDeleted=true`. A sync-token request omits `timeMin`, `timeMax`, and `orderBy`. On HTTP 410, reset the cursor and run a full read.
- `google.events` fetches the displayed date with `singleEvents=true` after a change, date navigation, or forced refresh. Keep calendar selections and automatic refresh preferences device-local. [Google incremental sync](https://developers.google.com/workspace/calendar/api/guides/sync)
- Windows stores OAuth tokens in Windows Credential Manager, with verified migration from the legacy DPAPI entry if necessary. Mac uses the frozen helper's `google.oauth.v1` Keychain entry. Never move token files between devices.
- Use simulated responses and synthetic profiles for development. Historical versions supported bidirectional OAuth editing. Current release lines open the event in Google Calendar for edits. [Development history](APP_DEVELOPMENT_HISTORY.md) · [Calendar sharing](CALENDAR_SHARING.md)
