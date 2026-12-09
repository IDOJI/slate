# Project sidebar implementation

The left rail shows projects. Open a project to see groups and tasks in the workspace. Group management and task details also expose group and ownership actions. The toolbar keeps direct workspace destinations, Tags, and Search available.

## Navigation and display

- The sidebar defaults to 280 px, resizes from 240 to 320 px, and collapses to a 64 px rail with Ctrl+/ or the header control. Collapse keeps project initials, color dots, hover names, project menus, search, sync, theme, and Settings. Width and collapse state are device-local.
- Header actions search projects, reset to name order, switch to manual order, open management, and add projects. Reordering has pointer and keyboard controls and preserves project IDs and task ownership. Separate footer indicators report online sync and local save status.
- Automatic project colors follow normalized name families. Explicit colors remain until reset. The timetable distinguishes projects with separate pastel colors even when their sidebar family color matches. Sidebar surfaces use the active theme.
- The top navigation uses eleven direct buttons. Ctrl+1–9, Ctrl+0, and Ctrl+Shift+1 follow their saved positions. Ctrl-drag changes order. Escape, modifier release, or an invalid drop cancels the gesture. Ctrl+Shift+0 resets zoom.

## Ownership and Legacy

Select a project or group search result in task details to save it immediately. A project change clears an incompatible group in the same mutation. Typing and canceling preserve the previous location. A failed save retains the attempted selection with retry and discard actions. This is the 0.6.134 interaction, following the earlier explicit Save flow.

Archive ordinary projects from the project menu, including projects with unfinished tasks as of 0.6.142. Legacy projects are omitted from normal navigation, search, and assignment. Open **Projects → Manage projects and groups → Legacy** to inspect history and restore. A versioned sort key preserves the original order through the existing schema. IDs, groups, tasks, and completion remain stored. Inbox and internal projects are protected.

## Verification

Use isolated profiles to verify sorting, collapse/resize, versioned project colors, ownership retry, archive/restore, task counts, theme contrast, focus, keyboard navigation, and persistence after restart. Current UI and release behavior are tracked in the [feature overview](FEATURES.md) and [release notes](RELEASE_NOTES.md).
