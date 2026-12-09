# D-Day calendar design and verification

The D-Day calendar shows flagged tasks and their reference dates. It shares the project filter and item actions with the D-Day timeline. Ordinary scheduled tasks and Google Calendar events belong to their existing views. The Project deadlines board is a separate D-Day view. [Features](FEATURES.md)

## Calendar behavior

- Validate a date-only deadline before displaying it. Calculate D-Day from local calendar dates, with D-Day for today, D−N for future dates, and D+N for past dates. Recalculate when the local day changes.
- In the deadline view, show up to two date chips and a keyboard-accessible overflow list. In the periods view, show the same deadlines plus up to three period lanes per week. A period spans today through a future deadline inclusively and is divided at week boundaries. Past items remain accessible by deadline. Selecting a past item can show its period to today.
- Keep a deterministic lane order and reuse lanes for continuing periods. A selected hidden item takes priority. Provide a separate overflow list for hidden periods. Date chips and period segments open existing details and completion actions.
- Use the same project color and filter in the timeline, calendar, and project rail. Changing mode, scrolling, or filtering must leave task data intact. Controls support keyboard focus, narrow layouts, and high contrast.

## Continuous weeks

Windows 0.6.143 supersedes the original fixed-month layout. The first visible week contains the selected deadline, the nearest upcoming deadline, the most recent past deadline, or today in an empty calendar. Project filtering uses the same rule.

The Monday-first calendar renders 26 initial weeks, loads 12 more at each edge, and retains at most 78. Earlier loading and distant-week eviction preserve the visible date and pixel position. Weekday headers stay fixed, the month heading and monthly counts follow scrolling, and weeks never repeat at month boundaries. Today, month arrows, and deadline shortcuts navigate to their corresponding weeks.

## Regression checks

Build the shared UI and a Windows executable with the [Windows guide](../windows/README.md). Set `SLATE_UI_RELEASE` and `SLATE_PLAYWRIGHT_MODULE`, then run from `windows/` with synthetic data.

```powershell
node tests/ui-dday-calendar-ux.mjs
node tests/ui-dday-calendar-accessibility.mjs
node tests/ui-dday-calendar-scroll.mjs
node tests/ui-dday-group-rail.mjs
node tests/ui-dday-completion.mjs
```

Cover duplicate/overflow deadlines, week and year boundaries, mode and project filters, past-only and empty calendars, keyboard and narrow layouts, undo, restart, and large event counts. Historical Windows 0.6.106 validation passed 321 unit tests, 92 native checks, and 45 UI checks. A synthetic 500-item model run measured 17.874 ms p95 on its test machine. Windows 0.6.143 added continuous scroll with 37 focused unit, 174 native, and 21 UI checks.

[Original design and detailed test record](https://github.com/IDOJI/slate/blob/d8687d9be8233afeb614311fee45a7c9a2b267e3/docs/DDAY_CALENDAR_UX.md)
