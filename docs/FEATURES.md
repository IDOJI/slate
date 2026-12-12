# Slate features

This overview describes integrated source. Consult the [development history](APP_DEVELOPMENT_HISTORY.md) for version, platform, and installation status. [Detailed release notes](RELEASE_NOTES.md)

| Area | Behavior |
| --- | --- |
| [In progress](#in-progress) | See one current task per project group. Pin groups, switch tasks and check off work without moving timetable blocks. |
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

## In progress

Open **In progress** at the top of the sidebar. Each card represents one project group with unfinished work. Tasks outside a group appear on a separate card for their project or Inbox. The progress bar counts completed tasks out of all live tasks in the group.

- Pin the groups you are working on. Choose **Pinned** to show just those cards. Search by project or group name.
- Expand **More tasks** and choose **Do now** to bring one task to the front and pin its group. Check it off to reveal the next task. Select its title to edit details. Use the card’s **+** to add another task to the same group.
- The group badge opens the nearest unfinished deadline, including overdue dates. **Compare deadlines** opens the existing D-Day comparison of each project's *latest* unfinished deadline. Tasks can appear in both views without a D-Day flag.
- **Due within 7 days** includes overdue groups and groups due through the seventh day after today. Each group appears once.

When no task is explicitly selected, the board prefers tasks with no open prerequisites, then overdue or due-today work, work scheduled for today or earlier, flexible work, and future starts. On devices with a task map it reads existing dependency links. It never writes to that map. A manual choice can override this order. Completing the last task removes that card until the group has unfinished work again.

Pins, current choices and the pinned-only view stay on the device. They do not change project ordering, task dates or time slots. Completion, task creation and detail edits use Slate’s normal save and undo behavior. Existing workspaces with open project tasks start on this board unless a startup view is already saved. Selecting the timetable or the board remembers that choice.

The integrated UI uses the same project, group and task records as the timetable. No new database fields or sync migration are required for this view. The host's existing sync protocol still applies.
