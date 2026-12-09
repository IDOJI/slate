# Slate App Development History

The **Program version** column identifies the release or shared source that changed. Windows and Mac have independent version numbers and release schedules. Each platform column records its own change and the evidence for it.

- **Source** means the change is in the named branch or commit.
- **Build verified** means a separate binary was built and exercised. Installation on the regular device is recorded separately.
- **Installation verified** refers to the device and date in the linked record. The device may have changed since that check.
- **No record** means the available history does not establish the other platform’s status for that change.

## Recent releases and integration

| Program version | Windows changes | Mac changes |
| --- | --- | --- |
| **Shared UI 0.7.32 / Mac source 0.10.34** · 2026-12-09 | **Source** at `e003d81`. D-Day adds a Project deadlines view with a shared days-from-today axis. Windows native build and installation are unverified for this change. | **Source** at `e003d81` includes the same view. The shared UI passed tests with a simulated Mac bridge. Mac native build and installation are unverified for this change. [Feature details](FEATURES.md) |
| **Windows 0.6.167** · 2026-11-23 | **Build verified** on the Windows release branch. Adds Ctrl+Shift+C date picking, automatic day/night themes, moving selected tasks across groups, clearer group headings and text selection, and PDF preview improvements. The existing executable was left in place. [Windows port and checks](https://github.com/IDOJI/slate/blob/28fa93c807154ac0ca5760810c05e5be9d967af7/Slate/docs/WINDOWS_MAC_PORT_20261123.md) | The Windows port uses Mac behavior as a reference. This release has no new Mac build or installation record. Its Windows changes are tracked separately from the shared UI 0.7.32 commit. |
| **Windows 0.6.166 / Mac 0.9.42** · 2026-11-18–19 | **Source** at `16ba464`. Prepares optional encrypted calendar settings sharing on Sync v3. The porting record does not verify the executable installed on the Windows PC. [Calendar sharing](CALENDAR_SHARING.md) | **Installation verified** on November 19. Ports Windows 0.6.162–0.6.166. Sync v3 and the keep-both policy remain active. Integrated source is **Mac 0.10.33 / shared UI 0.7.31** at `c6db2a7`. [Port and installation record](MAC_UPDATE_20261119.md) |
| **Windows 0.6.165** | **Source.** Adds Google event context menus, calendar identity and calendar colors. [Google Calendar](GOOGLE_CALENDAR_READONLY.md) | Included in **Mac 0.9.42**, with installation verified in the combined 0.6.162–0.6.166 port. |
| **Windows 0.6.164** | **Source.** Supports multiple private iCal feeds, with per-feed names, visibility and disconnect controls. [Google Calendar](GOOGLE_CALENDAR_READONLY.md) | Included in **Mac 0.9.42**, with installation verified in the combined port. |
| **Windows 0.6.163** | **Source.** Adds a sidebar action to refresh every readable connected calendar, including hidden ones. | Included in **Mac 0.9.42**, with installation verified in the combined port. |
| **Windows 0.6.162** | **Source.** Google Calendar becomes read-only across timetable scopes. The detail action opens the event in Google Calendar. [Google Calendar](GOOGLE_CALENDAR_READONLY.md) | Included in **Mac 0.9.42**, with installation verified in the combined port. |
| **Mac 0.9.41** · 2026-11-12 | No record of a separate Windows release for the hint removal. | **Installation verified.** Removes the keyboard hint from the task-date picker and shortens the popup. Integrated source is **Mac 0.10.32 / shared UI 0.7.30**. [Task date picker](TASK_DATE_SHORTCUT.md) |
| **Mac 0.9.40** · 2026-11-12 | The Windows release branch adds the equivalent Ctrl+Shift+C action in **0.6.167**. | **Installation verified.** Command+Shift+C opens the selected task’s scheduled-date picker. Integrated source is **Mac 0.10.31 / shared UI 0.7.29**. [Task date picker](TASK_DATE_SHORTCUT.md) |
| **Mac 0.9.39** · 2026-11-08 | The Windows release branch adds contrasting selection in **0.6.167**. | **Installation verified.** Improves text-selection contrast in titles and memos. Integrated source is **Mac 0.10.30 / shared UI 0.7.28**. [Contrast checks](TEXT_SELECTION_CONTRAST.md) |
| **Mac 0.9.38** · 2026-11-08 | Windows keeps Ctrl-click for multi-selection. | **Installation verified.** Control-click opens task details without immediately closing the panel. Integrated source is **Mac 0.10.29 / shared UI 0.7.27**. [Control-click fix](MAC_CONTROL_CLICK.md) |
| **Windows 0.6.161 / shared UI 0.7.26** · 2026-11-08 | **Source** at `5d8c2f3`. Sync v3 keeps the server original and a local conflict copy by default. [Windows rollout](WINDOWS_SYNC_KEEP_BOTH.md) | Matches the policy already active in installed **Mac 0.9.37**. This Windows change has no new Mac installation record. Integrated Mac source is **0.10.28**. |
| **Windows 0.6.160 / Mac 0.9.37** · 2026-11-08 | **Source** at `3ac5e5f`. Toolbar and Ctrl+Shift+B access to timetable carry-over. Integrates the preceding timetable and D-Day changes. | **Installation verified.** Ports the Windows 0.6.160 feature set with Sync v3 and the keep-both policy. Integrated source is **Mac 0.10.27 / shared UI 0.7.25**. [Mac deployment record](MAC_UPDATE_20261108.md) |
| **Mac 0.9.36 / shared UI 0.7.24** | The keep-both policy reaches the Windows Sync v3 release branch in **0.6.161**. | **Prepared source.** Adds conflict copies and archives for divergent edits. Integrated Mac source is **0.10.26**. The later Mac 0.9.37 record confirms installation with the policy active. [Sync policy](SYNC_KEEP_BOTH.md) |
| **Shared UI 0.7.23 / Mac source 0.10.25** · 2026-11-08 | **Source.** Merges the Windows 0.6.160 feature set into the integrated codebase. | **Source.** Preserves native keyboard controls, cross-group task movement and WebKit PDF support. Sync v4 remains staged in the integrated source. [Detailed notes](RELEASE_NOTES.md) |
| **Windows 0.6.155 / Mac 0.9.34** · 2026-10-31 | **Source.** Adds a searchable group picker for time blocks. | The **Mac 0.9.34 installed-source branch** uses the Windows 0.6.155 UI and Sync v3. At the merge, integrated source was **Mac 0.10.24 / shared UI 0.7.21**. [Merge and branch record](MAC_WINDOWS_MERGE_20261031.md) |

## Earlier milestones

Older Windows changes are grouped by version range for scanning. See the [detailed release notes](RELEASE_NOTES.md) for individual entries.

| Program version | Windows changes | Mac changes |
| --- | --- | --- |
| **Windows 0.6.156–0.6.159** | Adds Non-work timetable scope, important D-Days in both sidebar sizes and atomic group creation from time blocks. | Included in the **Mac 0.9.37** port of Windows 0.6.160. |
| **Windows 0.6.150–0.6.154** | Adds project selection during D-Day creation, restores D-Day shortcuts, carries over unfinished time blocks, fixes Enter-based creation and adds inline project renaming. | Shared workspace porting is documented for this period. Feature-by-feature installation dates are unavailable. [Mac engineering update](MAC_UPDATE_20261030.md) |
| **Windows 0.6.134–0.6.149** | Saves project/group selections immediately, adds compact sidebar and timetable controls, supports C: and D: paths, archives projects, improves D-Day scrolling and checklist editing, and adds timetable scope filters. | **Mac 0.9.31 and 0.9.32 were prepared.** The October 24–25 notes record Mac **0.9.30** as still installed at the time. [Detailed notes](RELEASE_NOTES.md) |
| **Windows 0.6.120–0.6.133** | Adds the Product v2 workspace, searchable ownership, activity exports, project navigation and colors, direct top navigation and shortcuts. | Windows 0.6.120 workspace changes were recorded in the October Mac port. [Product v2](PRODUCT_V2_IMPLEMENTATION.md) · [Mac port](MAC_UPDATE_20261019.md) |
| **Windows 0.6.106–0.6.119** | Improves D-Day deadline visibility and adds in-app image/PDF previews, tags, Matrix and Inbox triage. | No record establishes Mac installation dates for each Windows change in this range. [Detailed notes](RELEASE_NOTES.md) |
| **Shared UI 0.7.0–0.7.3 / Mac source 0.10.0–0.10.3** | Stages Google Calendar integration and Sync v4 changes, then adds D-Day Calendar and date display improvements. | **Source.** The parallel Mac 0.10.x line remains separate from installed 0.9.x builds. [Sync upgrade](SYNC.md) |
| **Shared UI 0.6.70–0.6.75 / Mac 0.9.12–0.9.17** | Shared UI updates cover D-Day Calendar, date formats, task details, category order, checklists and direct D-Day creation. | These changes were backported to the **Mac 0.9.x installed line** using the existing sync contract. [Detailed notes](RELEASE_NOTES.md) |
| **Shared UI 0.6.64 / Mac source 0.9.5** | Shared baseline includes D-Day undo and timetable layout improvements. | **Source.** Initial shared UI port from `3a3b8f5`, with the existing Mac credential helper and Google Calendar behavior. [Detailed notes](RELEASE_NOTES.md) |

## Add a release entry

Add one row when either platform changes, even if the other platform has no corresponding release. Record the actual version, what changed, the branch or commit, and the strongest verified status for that platform. When an existing change is ported later, record the receiving version and link it to the original row or release note. End with a link to the build or installation record when one exists.
