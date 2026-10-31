# Task tags and Eisenhower planning · Windows 0.6.111

Type `Review paper #Research #Review` when creating a task. Hashtags become separate tags, leaving a clean task title. Tags are case-insensitive and support Unicode letters/numbers, underscores and hyphens, up to 64 characters without spaces. A literal hashtag can be escaped as `\#text`. Existing titles and ordinary memo hashtags are not migrated automatically.

Category quick entry now uses `##category` (or `##"category name"`); `@date` and `$D-Day` retain their behavior. This makes `#Research` a tag even when a category named Research already exists. Category pickers work as before. Inline editing adds tags; task details can add/remove them without changing memo or checklist content. Click a tag chip to search globally; a query such as `#Research #Review` requires both tags. Existing search includes completed live tasks.

The sidebar **Tags** button opens a dedicated searchable popup with tag counts and the four predefined tags. These tags are available even in an empty workspace and are never assigned automatically:

| Tag | Urgent | Important | Matrix quadrant |
| --- | --- | --- | --- |
| `급O중O` | Yes | Yes | Do now |
| `급X중O` | No | Yes | Schedule |
| `급O중X` | Yes | No | Consider delegating |
| `급X중X` | No | No | Review later |

Open **Eisenhower Matrix** in the sidebar, immediately before **Routines**. **Time Table** is the first sidebar destination above **Inbox** (Windows 0.6.115). Drag unfinished tasks from Unassigned into a quadrant, between quadrants, or back to Unassigned. Each move replaces only the priority tags; unrelated tags, category/section, task identity, schedule, deadline, memo and checklist remain intact. A per-card selector provides a keyboard alternative. Double-click a card or press Enter on it to open the common task detail editor. Completed/deleted tasks and unavailable parents are excluded from the matrix. Tag counts include completed live tasks.

If multiple priority tags were manually assigned, the first stored tag determines the displayed quadrant; the next matrix move makes the classification exclusive. Changes use the latest task snapshot and the existing queued mutation path.

Startup opens today's Time Table at the current time. **Ctrl+Shift+T** (Mac **Cmd+Shift+T** in shared source) jumps there from another view and recenters the current-time line. It preserves open drafts/dialogs and text entry. The shortcut is listed in Settings → Shortcuts.

## Storage and compatibility

Tags use a versioned `<!-- slate-tags:v1 -->` JSON suffix in the existing notes field, immediately before the existing checklist suffix. No native database field, Supabase migration, sync protocol or credentials change. Untagged notes keep the existing encoding; malformed tag suffixes remain ordinary memo text. Older clients can show the suffix as memo text, and ordinary memo/checklist round trips preserve it. Rebuilding the shared Mac UI enables tag rendering there; this Windows release does not build or install a Mac binary.

Windows validation uses synthetic task data and isolated native profiles. No real task database, calendar credentials or attachments are used by these tests. See `windows/tests/task-tags.test.ts`, `eisenhower.test.ts`, `ui-task-tags-timetable.mjs` and `ui-eisenhower-tags.mjs`.

Validation for Windows 0.6.111: TypeScript, classic-script bundle parsing, 337 domain checks, 92 native checks and 32 isolated UI checks passed (11 tags/startup/shortcut, 8 matrix/library/routines, 8 attachment paste and 5 checklist shortcut). Light/dark/narrow screenshots were inspected. Only synthetic data was used; no Mac binary was built or installed.

Windows 0.6.113 navigation validation: TypeScript, classic-script bundle parsing, 337 domain tests, 92 native tests and eight matrix/library/routine UI checks passed. UI checks assert the sidebar order, one-click entry, absence of the nested tab/duplicate task list, Ctrl+Shift+T from the matrix, priority drag/drop, task details, translations, narrow/dark layouts and restart preservation. Seven existing subtask-reorder regression checks also passed with synthetic data.
