# Share calendar settings across devices

Calendar sharing is optional in Windows 0.6.166 and Mac 0.9.42. It uses the same Slate account on each device. Task sync and calendar reads work independently.

## Enable sharing

1. Review and apply [calendar-sharing.sql](../windows/supabase/calendar-sharing.sql) once in the existing Supabase project. The additive SQL is repeatable and preserves the task schema and RPCs.
2. Sign in to Slate. In **Settings → Calendar → Calendar sharing across devices**, start sharing on the first device.
3. Sign in to the same project and account on another compatible device and enter the connection code once. Keep the code private because it can decrypt private calendar addresses.
4. Use automatic sync or **Sync settings now**. The initial pairing prefers the shared settings for matching calendars and preserves device-only calendars. Stopping sharing pauses exchange on that device. Resuming uses the same code and retains connection history.

Shared settings include private iCal addresses, names, visibility, and iCal display colors. OAuth calendar visibility also syncs. Each device authorizes its own Google account access. OAuth tokens, secrets, login sessions, events, and downloaded caches stay on each device.

## Protocol v1

- `CalendarDocument` is `{version:1, entries:{[calendarId]:{[field]:{clock,writer,value}}}}`. Field order is `source,url,name,present,visible,color`. `source` is `ical` or `oauth`, visibility and presence are booleans, and color is lowercase `#rrggbb` or null. Validate every iCal URL against the private Google HTTPS feed rule.
- An iCal ID is `ical-<24hex>` from the first 12 bytes of SHA-256 over the stored UTF-8 URL. OAuth retains the Google calendar ID. The native host verifies URL/ID consistency without normalizing away existing identities.
- Stamp only fields that changed since the last applied baseline. The next clock is the document maximum plus one. The writer is a 32-character lowercase hex device ID. Compare clock, then writer, then serialized value. Independent fields converge regardless of merge order. A `present:false` tombstone propagates disconnects. Explicit reconnection writes a newer stamp.
- The code is `SLATE1-<43chars>`, generated from 32 random bytes encoded as unpadded base64url. These bytes are the AES-GCM key. The share ID is the first 16 bytes of its SHA-256, encoded as lowercase hex. Generate a random 12-byte IV and use a 128-bit tag. The UTF-8 JSON AAD is exactly `['Slate.CalendarSharing.v1', origin, ownerId, shareId, deviceId]`, with the normalized Supabase origin.
- The envelope contains only `{version:1,iv,data}`, with base64url IV and ciphertext including the tag. Serialize plaintext as compact UTF-8 JSON, with `version,entries`, IDs in JavaScript sort order, fields in the order above, and stamp keys in `clock,writer,value` order.
- Limits are 32 devices per share, 300 IDs, 100 active iCal sources, 512,000 plaintext bytes, and 700,000 base64url ciphertext characters. Pausing is local and does not revoke the key on other devices.

## Storage, sync, and verification

`public.slate_calendar_devices` is keyed by `(owner_id,share_id,device_id)`. Authenticated owners may select, insert, and update their rows. Anonymous access and deletion are denied. The client validates and merges documents for the same owner and share, then upserts only its own row. Lost responses retry against the retained local document.

Windows keeps `google.sharing.private` under DPAPI protection. Mac uses the frozen credential helper's `google.ical` Keychain entry and keeps OAuth separately. Dedicated bridges check the account binding and a baseline fingerprint before atomically applying settings. General WebView settings cannot access the private state. Conflicting local edits or failed writes preserve existing settings and allow retry. The task sync queue serializes sharing and reports sharing errors separately.

Synthetic tests cover merge convergence, encryption and authentication, independent edits, disconnect/reconnect, durable rollback, account isolation, lost receipts, and SQL reapplication. The Mac port record distinguishes installation from live server migration or Windows–Mac pairing. [Mac port record](MAC_UPDATE_20261119.md) · [Web Crypto AES-GCM](https://www.w3.org/TR/webcrypto/)
