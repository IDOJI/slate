# Slate Windows v0.1 product specification

This is the original Windows product design. The shipped app uses C# and WebView2 with shared React/TypeScript, SQLite, and Supabase. For the current implementation, see the [architecture](../../docs/ARCHITECTURE.md) and [Windows build guide](../README.md).

## Core workflow

Build a keyboard-first, local-first planner. A local transaction writes the task and its sync outbox entry, immediately updating the interface. Network synchronization runs independently, and the app remains usable offline.

| Screen | Purpose |
| --- | --- |
| Inbox | Capture tasks before organizing them |
| Project and group | Organize tasks and change their order |
| Today | Show today's scheduled work and deadlines, with earlier unfinished work separate |
| Upcoming | Show future scheduled tasks in date order |
| Calendar and timetable | See planned dates and time blocks |
| D-Day | Show the countdown or elapsed days from a selected deadline |

Create tasks with Ctrl+N and groups with Ctrl+Shift+N in a supporting view. Provide keyboard task reordering and movement between groups. Keep a detail editor for title, notes, scheduling, deadline, completion, and ownership. The scheduled date means when work is planned. The deadline means when it is due. Moving one does not change the other.

## Storage and sync

Persist project, group, and task IDs, ownership, ordering keys, dates, timestamps, and tombstones in SQLite. A deletion tombstone participates in sync and supports recovery. Preserve ordering through restart and avoid rewriting unrelated rows. Queue local writes and acknowledge each only after server confirmation. Retry after reconnect without creating duplicates.

Use Supabase Auth and owner RLS. Keep administrative keys, passwords, and tokens out of source and logs. Store credentials through the native host. Verify the project and account before syncing. [Sync guide](../../docs/SYNC.md)

## Release sequence

1. Verify local creation, movement, completion, Trash recovery, dates, and keyboard flow.
2. Verify SQLite migrations, restart, and offline persistence with test data.
3. Verify login and bidirectional exchange on two devices, including retries and deletion propagation.
4. Add later workflows such as routines, attachments, tags, and external calendars after the core paths are stable. [Product v2 design](../../docs/PRODUCT_SPEC_V2.md)

[Original v0.1 design](https://github.com/IDOJI/slate/blob/d8687d9be8233afeb614311fee45a7c9a2b267e3/windows/spec/product-spec.md)
