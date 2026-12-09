# Read-only Google Calendar

Windows 0.6.162 and Mac 0.9.42 display selected timed, recurring, and all-day Google events in all timetable scopes. Scope filtering applies to Slate tasks. Google events can be opened in Google Calendar for editing, and existing Slate tasks or previously copied events stay in place.

New OAuth authorizations request `calendar.calendarlist.readonly` and `calendar.events.readonly`. The native hosts reject `google.update`, `google.push`, `google.create`, and `google.delete` before network access, including for earlier grants. Existing grants still support reads. To reduce those grants at Google, revoke the old connection there and reconnect. OAuth polls every minute and iCal every five minutes. Focus and manual refresh also trigger reads. [Google Calendar scopes](https://developers.google.com/workspace/calendar/api/auth)

| Windows release | Behavior |
| --- | --- |
| 0.6.163 | The sidebar refreshes all readable connected calendars, including hidden ones. One failed read does not stop other reads. The last successful view and display preferences remain available during retry. |
| 0.6.164 | Add and name multiple private iCal feeds alongside one OAuth account. Visibility and disconnect work per feed. Duplicate URLs reuse the existing entry. Failed downloads or writes preserve active connections. |
| 0.6.165 | Event menus show the calendar name and open the event's original URL or the displayed date. Right-click, Shift+F10, and the menu key open the menu. Escape restores focus. Double-click and Enter open the event. |
| 0.6.166 | Optional encrypted sharing exchanges calendar connection settings across devices. [Calendar sharing](CALENDAR_SHARING.md) |

OAuth colors prefer event overrides, then calendar RGB and palette. iCal uses available color metadata, then a stable calendar default. **Settings → Calendar** can override or reset each iCal display color. Private feeds sometimes omit the Google color. Changing a Slate display color has no effect in Google.

The native bridge protects private URLs and caches. Verify reads, keyboard access, color fallback, writes blocked before networking, and failed-refresh retry with synthetic profiles. [Setup and development guide](GOOGLE_CALENDAR.md) · [Mac port record](MAC_UPDATE_20261119.md)
