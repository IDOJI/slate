# Slate features

This overview describes integrated source. Consult the [development history](APP_DEVELOPMENT_HISTORY.md) for version, platform, and installation status. [Detailed release notes](RELEASE_NOTES.md)

| Area | Behavior |
| --- | --- |
| Projects and groups | Search and sort projects, manage groups, and assign tasks through searchable ownership fields. Archive projects as Legacy and restore them with task membership and order intact. [Project sidebar](PROJECT_SIDEBAR_IMPLEMENTATION.md) |
| Inbox and planning | Capture tasks in Inbox and classify them by project or priority. Today and Upcoming show planned work. Calendar and Time Table support date and time placement. |
| Time Table | Filter Slate tasks by All, Work, or Non-work. Search for projects and groups while creating a block, and create a new group and block in one save. Eligible unfinished blocks can move to today at their prior times. [Group creation](TIMEBLOCK_GROUP_CREATION.md) |
| D-Day | Use the timeline or scrolling calendar for flagged deadlines. Project deadlines compares active projects on a common vertical axis using the latest valid deadline on unfinished tasks, including unflagged dates. Projects without dates remain visible. Open a project from its heading or the source task from its marker. [Calendar design](DDAY_CALENDAR_UX.md) |
| Priority and tags | Use tags for cross-project labels. Matrix classification keeps importance and urgency independent of ownership and schedule. [Tags and priority](TAGS_PRIORITY.md) |
| Task details | Edit dates, notes, ownership, checklists, and attachments. Preview local images and PDFs with bundled resources. Notes can open browser links through the native host. |
| History and recovery | Review completed tasks, Trash, and Recovery. Windows command history supports durable local Undo/Redo for eligible edits. Activity History can export a filtered text report. [Product v2 implementation](PRODUCT_V2_IMPLEMENTATION.md) |
| Interface preferences | Themes, language, navigation order, and date formatting can be adjusted on the device. [Languages](LANGUAGES.md) · [Text selection](TEXT_SELECTION_CONTRAST.md) |
| Google Calendar | Read timed, recurring, and all-day events across timetable scopes. Connect multiple private iCal feeds alongside OAuth. Optional encrypted sharing exchanges connection settings between compatible devices. [Read-only Calendar](GOOGLE_CALENDAR_READONLY.md) · [Sharing](CALENDAR_SHARING.md) |
| Online task sync | SQLite keeps local changes and pending writes. Supabase synchronizes tasks between devices using the same account. Release clients use Sync v3, while integrated source stages v4. [Synchronization](SYNC.md) |

Use the [Windows build guide](../windows/README.md) or [Mac build guide](../mac/README.md) to test a particular version. Platform keyboard and storage behavior are documented in those guides and the [architecture](ARCHITECTURE.md).

[Earlier feature and verification details](https://github.com/IDOJI/slate/blob/d8687d9be8233afeb614311fee45a7c9a2b267e3/docs/FEATURES.md)
