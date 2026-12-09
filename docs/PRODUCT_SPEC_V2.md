# Slate product and development specification v2

This design proposes a compact task workspace with safe organization, priority classification, and recovery. Proposed models and APIs below describe a target architecture. The [implementation record](PRODUCT_V2_IMPLEMENTATION.md) identifies the compatible features shipped with the existing SQLite and Supabase contracts.

## Workspace and editing

- Use a project → group → task hierarchy. Inbox tasks have no destination. A task can belong directly to a project without creating a default group. Keep ownership, priority, scheduled time, deadline, completion, and lifecycle independent.
- Use the sidebar for navigation, the center for work, and the detail panel for editing. Create a task with only its title. Preserve drafts on errors, and distinguish saving, saved, and failed states. Confirm how unfinished checklist items are handled before completing a parent.
- Show consistent counts of visible top-level unfinished tasks. Search title, notes, ownership, and tags while showing the current location. Preserve existing views, routines, attachments, Trash, and Recovery.
- Dragging within a parent changes order. Reparenting uses a separate move command with source, destination, affected counts, name checks, and confirmation. Provide keyboard and click alternatives. Cancel and filtering never commit order changes.
- Treat priority as independent nullable importance and urgency. Any unknown value places the task in the classification queue. Both false place it in the fourth quadrant. Quick classification snapshots its candidate IDs, supports skip and undo, ignores input composition and key repeats, and advances only after persistence. A failed operation leaves the task and selection available.

## Move and merge contracts

| Operation | Required behavior |
| --- | --- |
| Move a group | Preserve group and task IDs, completion, dates, notes, and attachments. Preview destination and counts. Reject a stale preview and resolve name collisions explicitly. |
| Combine groups | Pick a surviving group and transfer members atomically. Leave original task identities intact and avoid automatic deduplication. |
| Merge two tasks | Revalidate the preview and explicit field choices. Preserve original IDs, note provenance, checklist entries, and file references. Mark the absorbed task as merged with a reference to the survivor. |
| Undo or redo | Apply a recorded inverse or forward operation after checking touched values and current permissions. Preserve unrelated later edits, issue new revisions, and report conflicts with a recovery path. |

## Proposed data and command model

A task has either a `list_id` or a `direct_area_id`. Both null means Inbox. List membership derives its area from the list, and subtasks inherit ownership from their parent. Keep `completion_status` separate from `lifecycle_status` (visible, archived, trashed, or merged). Track entity, aggregate, and ordering revisions. Aggregate revisions include notes, subtasks, and file references so changes invalidate stale previews.

Keep operations, effects, previews, idempotency receipts, resource pins, and outbox events distinct. Use workspace-scoped ownership checks and database uniqueness constraints. In SQLite, serialize writes and keep the mutation and outbox in one transaction. PostgreSQL may use row locks and server transactions. [SQLite isolation](https://www.sqlite.org/isolation.html) · [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)

The proposed service exposes navigation at `GET /v1/navigation`, ownership resources under `/v1/areas` and `/v1/lists`, and command endpoints under `/v1/reorders`, `/v1/list-moves`, `/v1/list-merges`, `/v1/task-relocations`, `/v1/task-priority-changes`, and `/v1/task-merges`. Complex operations use matching preview endpoints, and `/v1/operations/{id}` exposes the result and undo/redo actions.

Each write carries a `clientCommandId` or `Idempotency-Key` and expected revisions. Identical retries return the existing receipt. Reject different payloads under the same key. A lost response leaves an uncertain result until the client checks the receipt or retries the same request. A preview has a consistent snapshot, target IDs, expected versions, affected counts, and expiration. Revalidate permissions, dependencies, and versions at commit. Return explicit errors for conflicts, stale previews, unresolved fields, and retryable database failures.

Separate attachment objects from task references. Transfer references transactionally, pin files and versions needed for recovery, and authorize downloads against current access. Garbage collection requires zero live references and recovery pins, a grace period, and a race-safe recheck. Keep recurrence rules separate from occurrences, and preserve date-only deadlines across timezone changes.

## Migration and release checks

- Audit deployed schema and behavior before converting data. Preserve IDs, existing group relationships, task content, and attachments. Use a reviewed mapping and a verified backup. Never infer a migration from name prefixes alone.
- Test stale previews, concurrent edits, failed writes, partial-transaction rollback, lost responses, authorization, multi-step undo, file preservation, occurrence deduplication, and offline recovery.
- Verify keyboard and clickable alternatives, input composition, focus return, narrow windows, contrast, and screen-reader behavior. Initial p95 targets were 100 ms for feedback, 200 ms for local saves, and 300 ms for search over 10,000 tasks. Record test conditions separately from results.
- Release high-risk move and merge actions only after command, permission, rollback, and recovery checks pass. The existing v3 entity protocol does not by itself provide server-atomic merge or attachment garbage collection. [Implementation and release gates](PRODUCT_V2_IMPLEMENTATION.md)

[Original detailed design](https://github.com/IDOJI/slate/blob/d8687d9be8233afeb614311fee45a7c9a2b267e3/docs/PRODUCT_SPEC_V2.md)
