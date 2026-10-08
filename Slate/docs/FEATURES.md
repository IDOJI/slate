# Windows 0.6.59 feature baseline

- The timetable toolbar offers Hide tasks / Show tasks to collapse its left planning panel. The calendar/task lanes expand into the freed space; date, grid scroll, task-list scroll and active list filter are preserved while toggling. The collapsed preference is device-local and survives screen changes and restarts. The shared React UI also applies when used by the Mac host.

- D-Day timeline uses compact rows with task/category at left, aligned distance bars in the middle and a single D-Day/date pair at right. Category group tabs filter the visible/keyboard task list, with stable per-category colors and counts; the explanatory sentence is removed. All groups retain the same linear day scale, task selection/editing and full-title hover text; the itemized view is unchanged.

- Developer attribution names Ido beside the app version in General settings, in Windows executable company metadata, package author metadata and the repository README. The developer label follows the selected UI language; the name stays Ido.

- Local save/saving status appears below sync connection status in the sidebar footer. The empty topbar is removed; both statuses retain their translations and the footer still opens sync settings.

- General settings offers Korean, English, Japanese and Simplified Chinese interface languages. Authored UI strings and date/weekdays use the selected locale; user task/category/section names and notes are unchanged. The device-local ui.language setting writes serially and restores the durable choice on failure. English/Japanese/Chinese relative @date tokens work alongside Korean tokens. Theme names and sidebar myth captions remain English as requested.

- Artemis timetable uses eight brighter section colors, stronger block fills and a five-pixel ownership stripe. Its moonlit forest canvas and other themes retain their palettes.

- Achilles joins the theme picker with a crimson cloak, bronze shield and sea-blue palette, distinct marble/bronze surfaces, an original shield-and-spear emblem and English identity. Theme ID achilles uses the existing device-local persistence contract; no current theme is changed automatically.

- Settings keeps a consistent viewport-aware dialog size and position across tabs. Only the tab content scrolls; the heading, close button and tab strip remain fixed. Changing tabs resets the content scroll without moving the dialog. Shared Windows/Mac UI.

- All 26 deity and hero names use English in sidebar identities and the theme picker, including tooltips and accessible names. Saved theme IDs, palettes and preferences remain unchanged. The shared UI applies this to future Mac builds.

- The current time line appears on every timetable date and continues to track the device clock. Current time scrolls within the selected date; Today and sidebar entry still return to today at the current hour. Theme contrast and pointer transparency remain unchanged. This applies to the shared Mac UI as well.

- The workspace topbar omits the MY WORKSPACE / current view breadcrumb on every page. The save indicator stays aligned on the right; the page title and navigation are unchanged. Shared UI carries this presentation change to Mac builds as well.

- Google account mode supports bidirectional event editing: drag, resize and double-click title/notes/time changes save to Google; minute polling, focus and manual refresh load remote changes. Occurrence IDs and ETags prevent series changes and stale overwrites. OAuth setup/import remains device-local, with iCal as an optional read-only connection. Actual account authorization is required; Mac/iPhone native OAuth is still pending. See GOOGLE_CALENDAR.md.
- The sidebar myth identity opens general/theme settings by mouse or keyboard and shows an English caption for every theme. Redundant theme/shortcut settings buttons are removed from the topbar; lower-left settings and the shortcuts tab remain available.

- The timetable planning panel defaults to Today unplaced and removes the redundant All tab. It includes unfinished tasks with a planned date or deadline matching the selected date and no valid block on that day; overdue-only tasks stay in Previous incomplete. Placing a task removes its card, unplacing returns it, and the counter matches visible cards. Other dates label the tab This date unplaced. Sidebar entry resets this default; completed block visibility on the grid still follows the user preference.

- Sidebar Time Table navigation switches to today and scrolls to the current hour using the Today/Current time handler, including repeated clicks while already in the timetable. A one-shot request is consumed after the grid mounts, so later calendar date double-clicks and Back/Forward visits retain their chosen dates. Reduced-motion preferences are honored.

- Google Calendar Settings uses a compact read-only service card, a masked URL/connect row with private Google URL validation, expandable instructions and a one-line privacy note. Connected state replaces URL entry with calendar name, last sync, manual sync, change address and disconnect; it shares the timetable hook status so sync/error updates stay live. Automatic five-minute refresh remains unchanged. No cosmetic-only interval/startup/cache toggles are shown.

- Task detail category choices and destination category groups are sorted by name (Korean 가나다 / Latin alphabet, case-insensitive, deterministic ID tie-break). This is a presentation-only sort; saved sidebar order, IDs, task ownership and section order remain unchanged.

- All 26 myth themes now have distinct canvases, sidebars and three-color stories, with a persistent original SVG crest beside the theme name. Zeus uses lapis/gold, Hera emerald/purple, Poseidon sea/coral, Athena olive/bronze, Apollo sun gold/laurel and Orpheus teal/lyre gold. Artemis, Ares, Hephaestus, Hades and Nyx use distinct dark surfaces. Semantic text contrast remains at least 4.5:1. Timetable section colors derive from the selected palette while retaining consistent ownership colors within that theme. Theme IDs/preferences and task data are unchanged.

- Previous incomplete includes overdue planned dates or deadlines, even without a prior time block. Already placed today, completed and deleted tasks are excluded. A deadline-only task is placed as a new 30-minute block; its deadline and identity remain unchanged.

- Task detail Section / destination lists all active categories and their sections. Selecting another category section updates category and section together; selecting a category root moves without a section. Scheduled date/time, deadline, notes and task identity remain unchanged.

- Dragging overdue/unplaced tasks shows an actual block preview in the task lane. Window-level pointer tracking keeps fast gestures active across the list boundary; dropping in the read-only Google lane explains where tasks can be placed. Previously unfinished task placement is verified to retain task identity and metadata.

- Timetable resizing captures the stable table instead of a moving handle, keeps working as overlap columns reorder, auto-scrolls at viewport edges, and accounts for scrolling in the end-time calculation. Escape/capture loss cancel without writing. Resizing snaps to 15 minutes with a 15-minute minimum (clamped at midnight), and the visible handle is wider.

- Double-clicking a placed timetable task opens inline editing, including #category, @date and $D-Day commands. Stable pointer capture begins only after the drag threshold, allowing ordinary clicks/double-clicks to reach the block while keeping overlap-crossing drag movements reliable.

- The timetable Previous incomplete tab lists unfinished tasks with overdue planned dates or deadlines, ordered by date/time. Opening it switches the target timetable to today. Dragging reschedules the same task and preserves its duration, deadline, ownership and notes; it immediately leaves the carry-over list. Completed, deleted and already-placed-today tasks are excluded.

- Mouse side Back/Forward buttons and Alt+Left/Right switch between a calendar-opened timetable and its original calendar month/day. Returning preserves a forward destination with the last timetable date; opening another day or navigating elsewhere replaces that history. Inline edits are saved before navigation and open dialogs/new drafts block history navigation.

- Alt + Left returns from a calendar-opened timetable to the original month and selected date, using the same save-before-navigation behavior as the back button. The shortcut is listed in Settings and does not invent a calendar destination for direct timetable visits.

- The timetable Today button switches to today and scrolls to the current time, including when today is already selected. It uses the same behavior as Current time and honors reduced motion.

- New timetable tasks default to 30 minutes from slot clicks, the add button, keyboard creation, and unscheduled task drops. The final slot ends at 24:00; existing blocks retain their duration.

- Timetable block dragging keeps pointer capture on the stable table while overlap columns and DOM order change; moving past another event preserves duration in either direction.

- The timetable left task area has a tinted background and distinct border. Compact task cards display category/section names beneath the title, a deterministic section color stripe and matching light fill. Placed task blocks share the group color and show full ownership in tooltips; sectionless tasks use their category color. Text and backgrounds adapt to the active theme. No task data or schema changes are required.

- Google Calendar now uses a private iCal URL, without OAuth/login or Cloud setup. Windows validates and downloads the feed, keeps URL/cache encrypted locally, displays calendar name and fetch time, and refreshes every five minutes or on demand. Shared ICS parsing expands recurring events and handles exclusions, moved/cancelled occurrences, all-day events and timezone definitions. Disconnect preserves imported tasks. See [setup and porting contract](GOOGLE_CALENDAR.md). Live verification still requires the user's private feed URL entered directly in app settings.

- Today and timetable lists include active tasks whose planned date or deadline matches the day. Today's list also includes overdue planned dates/deadlines. Deadline-only tasks in any active category/section are unplaced candidates; future/past scheduled time ranges do not appear as today's placed blocks. Matching both dates never duplicates the task. Drag placement preserves the deadline and category/section ownership. Today grouping and keyboard order use the same effective date.

- The timetable toolbar has a prominent Current time button. It switches to today if necessary, then scrolls the current hour into the upper third of the day viewport. It shares the current-time line's theme-adaptive contrast color and honors reduced-motion preferences; calendar/date navigation keeps its existing behavior. The left list's All/Unplaced filters use the same solid contrast fill for the selected option, with a clear border and readable text for the unselected option.

- Historical 0.6.30 OAuth setup was replaced by private iCal in 0.6.45. Google events remain read-only with native write rejection; no OAuth client is needed for the current Windows connection.

- The inline editor opened from timetable tasks has a working completion checkbox. Clicking saves title/quick-command edits and toggles completion in one mutation. Completed tasks can also be reopened; Ctrl+Z restores a completion without discarding the saved edits. Empty/invalid input and pending saves disable the checkbox.

- Drag a placed task back onto the left timetable task list to clear only its start/end minutes. The task, scheduled date and other fields remain intact and it reappears in the unplaced filter. The inbox highlights the drop target; drops outside the inbox and task lane leave scheduling unchanged. Native UI regression verifies persistence across restart.

- New/unplaced task drops use a 30-minute duration. Moving an already placed task preserves its duration; prior-day ranges do not become the default for a new day. Half-hour blocks reserve two readable text lines and resize-handle space. The current-time badge sits on the time axis with a thin horizontal line, avoiding task-title obstruction.

- Shared timetable redesign: compact 48px inbox rows grouped by selected day and overdue tasks; quiet date badges and filters; no large page heading or repeated drag instructions. One 55px time axis serves two equal lanes (neutral Google Calendar, burgundy task blocks). Overlaps are positioned independently within each lane; task drops/creation target the right lane, with 15-minute snapping, keyboard movement, resizing and properties retained. The lane headings remain above the scrollable day. This UI is also used by the Mac host when rebuilt.

Mac 0.7.1 reuses this shared UI/domain and Supabase contract with a native AppKit/WKWebView/SQLite/Keychain host. Command+Q saves locally and exits. See [Mac build](../mac/README.md) and [online sync verification](SYNC.md). Google Calendar is not implemented on Mac. Local attachments and device preferences are not synchronized.

- Today's timetable uses the same planned/deadline-date eligibility as Today, including overdue tasks. Other-day time blocks appear as unplaced candidates, never as today's scheduled blocks. Dragging assigns the selected planned date and time while preserving the deadline; other dates show exact planned/deadline matches. Local Git commits and `legacy/Save-Snapshot.ps1` preserve code versions; GitHub upload requires explicit user authorization.

- Main view omits empty-section task grouping, section jump text, promotional subtitles, and the new-task button. Settings are organized into General, Calendar, Sync, and Shortcuts tabs; the shortcuts tab lists keyboard controls.

- Category lists initially sort within each section: completed first, deadline ascending (undated last within each completion group), then title using Korean locale alphabetical ordering. Ctrl+Up/Down moves the selected task exactly one visible position within its section; the first move saves the displayed order as manual sort keys, and later moves swap adjacent positions. A section's manual mode survives app restart on that Windows device. Completed rows can be moved when the strike-through display option shows them. Other sections keep their own ordering; Ctrl+Shift+Up/Down moves a section itself.

- Calendar visual distinction: holiday names use dark red text; deadline task labels use dark blue text on a pale blue badge, with a blue leading border. Semantic colors stay consistent across themes; weekend/holiday day shading is preserved.

- Calendar date drag/drop: drag a scheduled label to change scheduledDate, or a deadline label to change deadlineDate. Preserve timetable minute ranges, D-Day and other task fields. Same-date scheduled/deadline entries are separate. All entries are accessible through scrolling within the day; adjacent-month visible cells accept drops. Date double-click remains unchanged.

- Subtask keyboard navigation: Ctrl+Enter focuses the first existing subtask; Up/Down moves between entries (stops at boundaries); Ctrl+K toggles only the focused subtask. Focus is highlighted. Typing, IME composition and parent completion remain separate.

- Ctrl+Enter detail panel: subtask checklist with Enter/add, title editing, completion toggles, removal and completed/total count. Parent completion stays independent. Saved with parent notes using the existing sync schema.

- Category → optional section → task; rename, soft delete and trash restore.
- Section collapse/expand, Left/Right on selected heading, category section jump, Ctrl+Shift+N creation, section movement with tasks via Ctrl+Shift+M.
- Task quick entry/edit: #category autocomplete/create, @date scheduled date, $days or $YYYYMMDD D-Day deadline.
- Ctrl+N in current section; Enter inline edit, Ctrl+Enter properties; Ctrl+K complete/uncomplete; Ctrl+S today deadline; Ctrl+D D-Day.
- Shift+arrows and Shift+click range selection; Ctrl+Backspace multi-trash; drag selected tasks into section or sidebar category/inbox.
- Ctrl+Z reverses recent task deletion or completion during this session; batch deletion restores together; text input retains native undo.
- Ctrl+arrows reorders within current grouping/date constraints, Ctrl+F category search with arrows/Enter.
- Calendar scheduled/deadline labels, weekends/Korean public holidays shaded red, holiday names/refresh/cache, double-click date opens timetable and back returns.
- Time Table 00:00–24:00, 15-minute placement/resizing, current-time contrasting line, right-click properties. Left list shows all scheduled tasks for that date, unplaced first, with unplaced-only filter. Drag to assign time. Sidebar opens today. Deadline-only tasks are not scheduled tasks.
- Deadline badge: yesterday/today/tomorrow/2–7 days later; other dates ISO; overdue red.
- D-Day list and timeline; daily/weekly routines; 25 mythology palettes; readable typography; Ctrl +/-/0 zoom.
- Local SQLite, backups, optional Supabase account synchronization. Optional read-only Google Calendar display/import with app-provided OAuth setup.

Mac parity should be tested feature by feature. A Git pull updates source, not installed apps or private tasks. Rebuild and install each platform's artifact; use Supabase for task data.
