# Slate

Slate is a desktop task planner for Windows and macOS. It stores tasks locally in SQLite and can sync projects, groups, tasks, schedules, D-Days, and routine records across devices through Supabase.

## Build and release branches

- The Windows release branch uses the hosted Sync v3 service. [Windows release source](https://github.com/IDOJI/slate/tree/codex/windows-0.6.95)
- The `main` branch contains the integrated Windows and Mac source. Sync v4 is staged and requires a server migration before deployment. [Migration and verification](Slate/docs/SYNC.md)

[Windows build guide](Slate/windows/README.md) · [Mac build guide](Slate/mac/README.md) · [Features](Slate/docs/FEATURES.md) · [Architecture and data contract](Slate/docs/ARCHITECTURE.md)

## Data and synchronization

| Data | Location |
| --- | --- |
| Application source and developer documentation | This GitHub repository |
| Tasks and device preferences | Local storage on each device, with task data in SQLite |
| Shared task data | Supabase PostgreSQL |
| Slate sign-in | Supabase Auth |

Slate saves changes locally first. The Windows app checks for changes about every 30 seconds while it is running and online. Device preferences and session undo history are local. Each device keeps its own database and sign-in tokens.

## Connect an existing account

The configured Supabase project is `slate`, with project ID `vattytbpkgbelivfuqgh` and API URL `https://vattytbpkgbelivfuqgh.supabase.co`. Project owners manage authentication and data in the dashboard. [Supabase dashboard](https://supabase.com/dashboard/project/vattytbpkgbelivfuqgh)

1. Use the same project URL and existing Slate account on both devices.
2. Find the project's publishable key (`sb_publishable_…`) under **Connect** or **Settings → API Keys** in Supabase. Keep account passwords, session tokens, and administrative keys out of the repository. Use only the publishable key in the app. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
3. In Windows Slate, open **Settings → Online storage · Device sync**. Enter the URL, publishable key, and existing account credentials, then sign in. For an existing connection, select **Sync now**.
4. Check the connected account, pending changes, last sync time, and any error message.

The account used to manage the Supabase dashboard serves a separate role from the account used to sign in to Slate.

## Set up or recover a Supabase project

Connecting another device to a working Slate project requires no schema change. For a new test project or a schema repair, follow these steps.

1. Confirm the target Supabase project and enable email/password authentication. Use a separate project for development tests when possible.
2. Review the schema and back up production data before applying changes. Run the complete schema in **SQL Editor → New query**. It creates or upgrades the task tables, mutation receipts, access rules, and storage functions. [schema.sql](Slate/windows/supabase/schema.sql)
3. Run `select public.slate_schema_version();`. The release clients using Sync v3 expect version **3**. Deploying the staged Sync v4 client requires the separate migration and a verified server version of **4**. [Sync migration guide](Slate/docs/SYNC.md)
4. Configure the target project's URL and publishable key in Slate. Use a verified test account for a test project or the existing Slate account for the existing project.

Slate polls Supabase, so Realtime is optional. Keep row-level security (RLS) enabled. The client writes through `slate_apply_change`, and RLS limits reads to the signed-in account's data.

### Email confirmation links that open localhost

If an email confirmation link opens `localhost:3000`, try signing in to Slate first. The account may already be confirmed. If sign-in fails, verify the user's email confirmation status under **Authentication → Users**. In **Authentication → URL Configuration**, set the Site URL and allowed redirect URLs to a working confirmation page. A redirect into a Mac app requires the app to handle that callback. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## Build and connect on macOS

1. Clone this repository and open its root directory. The Mac host is under `Slate/mac/`, and the shared React and TypeScript UI is under `Slate/windows/`.
2. Follow the build guide for the signing, Keychain, and server-version requirements of the selected release. [Mac build guide](Slate/mac/README.md)
3. Validate the build with test data and a separate Slate test account before connecting it to existing data.
4. Sign in with the same project URL, publishable key, and Slate account as Windows. Let each device create and maintain its own database and credentials.

## Verify synchronization

Select **Sync now** and check that the last sync time updates, the pending count reaches zero, and the app reports no errors. With a test account, verify that tasks appear on both devices, edits sync in both directions, completion and restore actions agree, and offline changes sync once after reconnecting.

| Symptom | What to check |
| --- | --- |
| Signed in, but existing tasks are missing | Confirm both devices use the same project URL and Slate account, then verify sync on each device. |
| Changes remain pending | Check the app's error message, network connection, sign-in status, and Supabase project status. |
| Timetable, D-Day, or schema errors | Check that the server schema matches the client version. |
| The installed app looks the same after pulling from GitHub | Build and install the updated application on that device. |
| Google Calendar events are missing | Check the optional Google Calendar connection separately from Slate task sync. |

## Share development changes

Check for local changes before fetching or pulling. Run the relevant checks and update the documentation before committing. Pull and build on the target platform to use the updated app. Keep executables, real task databases, credentials, and private notes out of Git.
