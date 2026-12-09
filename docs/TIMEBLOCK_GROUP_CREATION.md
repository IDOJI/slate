# Create a group while planning a time block

The group picker in the time-block creation dialog accepts a new group name. When there is no exact normalized match, select **Create group: name**. The selection stays in the draft until the time block is saved.

The group and task are submitted together through the existing native transaction and synchronization outbox. Cancelling the dialog creates neither row. A failed save preserves the draft for retry. Saving rechecks the current project/groups and reuses a matching active group, including normalized Unicode/case matches, rather than creating a duplicate. Deleted names remain reserved. Names use the existing 80-character/control-character validation.

Changing the project clears the pending group. The draft tracks the effective project identity, including a new project named in title directives. Changing that identity clears the pending group; saving revalidates it against the latest snapshot. Archived/deleted projects cannot receive a new group. Time range, date, tags and title keep their existing behavior.

The searchable field retains keyboard navigation, IME protection, Escape/Tab cancellation and busy-state protection. Existing pickers without group creation keep their original behavior. English, Japanese and Simplified Chinese labels are included.

Validation: 454 installed-source / 460 integrated-source TypeScript tests, type checking, production build and native synthetic tests. A headless isolated Mac-bridge UI test covers empty-project creation, cancel without writes, IME, failed save/retry, atomic ownership, normalized group reuse and reload. No real task/account data is used by these tests.

Versions: Mac release source 0.9.35 (Sync v3), integrated Mac 0.10.25 / shared 0.7.22 (Sync v4 staged). This change does not migrate the server or credential storage.

2026-11-08: shared 0.7.23 imports the Windows 0.6.159 draft/project identity handling and keeps the existing Mac regression coverage. The Mac source version and staged Sync v4 deployment boundary remain unchanged.
