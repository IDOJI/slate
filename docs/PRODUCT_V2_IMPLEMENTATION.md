# Product v2 implementation · Windows 0.6.120–0.6.126

The sections below describe the original release. Windows 0.6.134 restored immediate ownership saves, and 0.6.142 expanded Legacy archiving to projects with unfinished tasks. [Current sidebar behavior](PROJECT_SIDEBAR_IMPLEMENTATION.md)

**2026-10-23 sidebar specification update (0.6.126):** The supplied project-sidebar DOCX supersedes the 0.6.121 immediate ownership-save interaction: searchable project/group selections are drafts until Save; Cancel discards them. The sidebar shows projects only. Groups remain in the main workspace, group manager and task detail. Global Menu retains all hidden destinations and search/sort actions. Project color metadata composes with the existing legacy/manual-order envelope without rewriting IDs or introducing a schema migration. See [sidebar acceptance report](PROJECT_SIDEBAR_IMPLEMENTATION.md).

**2026-10-23 project lifecycle update (0.6.125):** The current interface calls the category level **projects** instead of areas. Completed projects can be archived as Legacy, hidden from normal navigation/search/assignment, then inspected/restored in the project/list manager. Child tasks/lists, names and IDs remain intact. A versioned existing category sortKey value carries the archive timestamp and original order through schema v3; old clients require the matching lifecycle UI to hide it. Native local commands validate completion and block child writes while archived. No server schema migration or Mac binary deployment is included.

**2026-10-21 ownership update (0.6.121):** Later user feedback supersedes the explicit Apply UX below. Area/list fields now support search, and selecting a result immediately saves the pair atomically; choosing an area clears the old list in the same write. Typing/cancellation does not save. On failure the original database membership is preserved and the attempted selection remains available for retry.

The supplied [product specification](PRODUCT_SPEC_V2.md) is the target contract. This release implements the compatible workspace, priority and local command changes below. It is **not a deployment of the proposed server schema or of task/list merging**.

## Technical decisions and preservation

| Decision | Existing system and this release |
| --- | --- |
| Framework | React/TypeScript in Windows WebView2; C#/.NET Framework host. The shared source remains buildable for Mac; no Mac executable was built or installed. |
| Authority | SQLite commits local edits and a transactional outbox. Supabase protocol/schema v3 exchanges entity rows. It does not supply the workspace command/aggregate version/permission APIs proposed in the specification. |
| Hierarchy | Existing category IDs are presented as **areas**, existing section IDs as **lists**. Task IDs and both relationships stay intact. No underscore-based split, prefix rewrite, automatic “General” list, or PhD relocation occurs. |
| Existing section data | It remains the existing list data. There is no destructive category-to-list migration and no third level is discarded. |
| Names | Trimmed display, 80 Unicode scalar limit, NFKC plus a frozen full case-fold table shared by TypeScript/C#. New, renamed, restored and reparented names reserve sibling tombstones; unchanged legacy names and remote-import compatibility remain. |
| Priority | Nullable important/urgent flags use a validated versioned notes envelope, separate from ordinary tags. Legacy priority tags are read as a compatibility fallback; an explicit classification writes flags and removes only those legacy priority tags. No opening-time migration occurs. |
| Recovery | Existing synchronized Recovery records and completion/project events retain their meaning. A separate device-local durable operation journal records semantic commands. No retention job or physical file/row deletion is added. |
| Attachments | Existing attachment IDs/bytes remain in the existing local store. This is not a Supabase Storage connection or a transactional blob/reference/pin store. |

## Implemented interactions

- Compact area → list → task navigation, independent disclosure/name actions, per-area list creation and a hierarchy management dialog. Selecting a list scopes its task screen; area navigation returns to all lists. Navigation never changes an edited task's ownership.
- Sidebar resizing with keyboard and pointer input. Compact rows, system type and selected-title expansion preserve task visibility. Search includes area/list names and existing title/memo/tag behavior.
- Same-parent sorting uses explicit handles, a pointer movement threshold, insertion markers, Esc/cancel/Tab cancellation, keyboard pickup/commit, and clickable move up/down/top/bottom alternatives. Cross-area list drops cannot reparent. Filtered reordering is disabled.
- Task detail ownership is a draft: changing area clears the list, only the chosen area's live lists are offered, and **Apply** writes the pair together. Failed writes retain the draft. Native validation rejects a mismatched pair independently of the picker.
- List moves preview source/destination and open/completed/trashed member counts. Existing IDs, dates, completion, notes/checklists and attachment references remain; the entire section and all task rows move atomically in a local-only workspace. A changed aggregate invalidates the preview. Duplicate names require renaming; lists are never silently combined.
- Matrix has a neutral four-quadrant view, area filter, collapsed classification queue, deadline/creation/ID order, keyboard/pointer classification menus, completion and common details. A narrow layout selects one quadrant rather than forcing horizontal scrolling.
- Quick classification fixes its initial task IDs, treats skipped/excluded/classified separately, finishes after all skips, awaits successful storage, ignores IME/key repeats and confines shortcuts to its modal. Numeric shortcuts can be disabled. Undo restores only priority fields; a concurrent priority change blocks it, while unrelated memo/title/date edits are preserved.
- Completing a parent with unfinished checklist entries asks whether to complete the parent alone or the checklist too. Both choices preserve every checklist ID and original content.
- Semantic edits receive stable command IDs and field baselines. The SQLite transaction patches only intended fields and rejects stale touched values. Same-ID retries return the original receipt; different payloads cannot reuse an ID. Lost replies retry the exact request, preserve unresolved requests on this device and block another write until its result is resolved.
- Settings → History → **Change history** exposes durable local command Undo/Redo. Text editing keeps native text undo. Inverses verify touched values, preserve unrelated newer edits, and use new timestamps/outbox revisions. Created rows are tombstoned on inverse rather than physically removed. Safe earlier inverses remain usable after later inverses.
- Existing v3 databases receive a unique consistent backup before the local journal tables are initialized. The previous SQLite schema version and outgoing entity fields remain unchanged.

## Explicit release gates

| Not activated | Reason and required next step |
| --- | --- |
| Automatic hierarchy conversion | The existing category/section model is retained. Any future grouping of prefixed category names needs a reviewed mapping including existing section preservation. |
| List movement in a configured synchronized workspace | Supabase v3 sends separate entity updates, so a local transaction cannot promise server-atomic cross-device movement. The dialog explains this and disables confirmation. A server command/expected aggregate version and compatible clients are required first. Mac also requires its own native operation support. |
| List combination and individual task merging | No unsafe merge button is published. The current local attachment store cannot atomically move/pin file references with SQLite; the deployed server lacks command previews, relation versions and validated Undo. See the [move and merge requirements](PRODUCT_SPEC_V2.md#move-and-merge-contracts). |
| Blob uploads, recovery pins and GC | There is no new upload or deletion path. File preservation therefore does not depend on an unverified GC implementation. A transactional reference model and authorization checks must precede merge release. |
| New archive lifecycle and external/repeating-task merge | Existing Recovery is not relabeled as Archive. Lifecycle/recurrence/external relationship migration needs a compatible server contract. Existing routines and Calendar features are retained. |
| Server command schema deployment / old-client write blocking | No live server, credentials, RLS policies or legacy client permissions are modified. SQL authoring is not equivalent to successful live multi-device deployment. |
| Full performance/accessibility certification | Synthetic functional/layout/contrast/focus tests are recorded separately. A full 10k-task p95 benchmark, VoiceOver audit and physical Mac release are not claimed. |

These gates deliberately follow the specification's requirement to withhold high-risk actions until transaction, concurrent-edit and recovery checks are available. They do not require deleting or rewriting current user data.

## Validation

Final checks: **365 unit tests, 142 native checks and 33 isolated UI checks passed**. Native tests cover idempotency, stale-field rejection, unrelated edits, transaction rollback, parent consistency, Unicode collisions, durable multi-level inverse/redo, synthetic consistent backup restoration and receipt replay. UI tests use isolated C: profiles and synthetic tasks/files; they do not read or upload the real task database or credentials.

- Native report: `windows/tests/native/run-20261019-173053-9093ccab/native-self-test.json`.
- Priority/quick classification: 10 checks, `windows/tests/browser-run-product-v2-priority-2026-10-19T08-33-04-343Z/ui-report.json`.
- Workspace, ownership, history and reply recovery: 8 checks, `windows/tests/browser-run-product-v2-workspace-2026-10-19T08-33-46-711Z/ui-report.json`.
- Existing attachment paste: 8 checks, `windows/tests/browser-run-attachment-paste-field-2026-10-19T08-37-41-750Z/ui-report.json`.
- Existing checklist ordering: 7 checks, `windows/tests/browser-run-subtask-reorder-2026-10-19T08-39-34-173Z/ui-report.json`.

Populated light/dark and narrow screenshots were inspected. The workspace fixture contains 43 synthetic tasks, including completed/trashed members. Checklist and attachment regression checks preserve original IDs/content across restart. Test harness expectations were updated for the existing Settings → History trash route and native-issued timestamps rather than weakening the preservation assertions.

A local Node v24.19.0/win32 model-only search measurement used 10,000 synthetic tasks, two areas, one list and 25 repetitions: median **3.97 ms**, p95 **8.78 ms**. This excludes rendering, database I/O and network access; it is not a complete 10k-row UI performance claim or a virtualization implementation. Full large-list rendering and assistive-technology audits remain explicitly unverified.

The sorting design includes clickable alternatives because [WCAG's dragging criterion](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) treats these separately from keyboard alternatives. Modal focus behavior follows the [WAI-ARIA modal pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Native command serialization uses SQLite transactions, consistent with [SQLite isolation](https://www.sqlite.org/isolation.html); PostgreSQL row-lock syntax is not used in the Windows database.


### Ownership search verification · 0.6.121

On 2026-10-21, type checking, production build, 12 focused organization/i18n unit tests, 142 native checks, 7 searchable ownership UI checks and 8 workspace regression checks passed. Synthetic UI reports: windows/tests/browser-run-organization-search-2026-10-21T04-48-45-746Z/ui-report.json and windows/tests/browser-run-product-v2-workspace-2026-10-21T04-49-21-281Z/ui-report.json. Light and dark/narrow screenshots were inspected. Checks cover IME/cancellation, immediate dependent pair saves, invalid relationship rollback/retry, duplicate-save prevention, localization and restart persistence.
