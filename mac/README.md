# Slate on macOS

The AppKit/WKWebView host uses SQLite for tasks and Keychain for credentials. It bundles the React/TypeScript UI from [windows/src](../windows/src/). Project deadlines is included in integrated Mac source 0.10.34 and shared UI 0.7.32. The release record distinguishes integrated source, prepared builds, and verified installations. [Development history](../docs/APP_DEVELOPMENT_HISTORY.md)

The [In progress board](../docs/FEATURES.md#in-progress) is part of Mac source 0.10.35 and shared UI 0.7.33. Mac release 0.9.57 backports the board and Project deadlines onto the 0.9.56 release line. Keep the release host, credential helper, sync implementation and existing planner views when porting.

## Build and update

Install macOS 13 or later, Xcode Command Line Tools, Node.js, and pnpm 11.19.0. Use an existing stable signing identity for an installed app. Supply its certificate fingerprint in `SLATE_SIGNING_IDENTITY`, or set `SLATE_SIGNING_CERT_SHA1` separately when the signing identity is named.

From the repository root, run:

```sh
zsh mac/build-app.sh
```

The build uses frozen dependencies, verifies the signed credential helper, and runs native self-tests before producing `mac/release/Slate.app`. It can reuse the helper from `/Applications/Slate.app`, a baseline selected by `SLATE_SIGNED_BASELINE_APP`, or the absolute bundle path in `SLATE_CREDENTIAL_SERVICE_CACHE`. Keep the installed helper and its signature intact during updates. Follow the documented procedure for first-time helper creation. [Signing and Keychain](../docs/ARCHITECTURE.md#mac-signing-and-legacy-keychain-partitions)

Check the selected release's sync protocol before installing. The validated Mac 0.9.42 release uses Sync v3. Integrated source stages Sync v4 and requires a compatible server. [Sync guide](../docs/SYNC.md)

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Command+Q | Quit after saving |
| Command+, | Open Settings |
| Command+[ or Option+[ | Toggle the timetable task panel |
| Command+Shift+C | Choose the selected task's scheduled date |
| Command+click | Add or remove a task from selection |
| Command+Up or Down | Move selected tasks, including across groups |

## Validation

Run the shared TypeScript tests and production build from `windows/`. Use synthetic profiles for native and browser tests. Check signing, the frozen helper, and data preservation before replacing an installed app. Verify live device-to-device sync separately with test data. [Mac porting checks](../docs/MAC_UPDATE_20261119.md)
