# Mac Control-click task details — 2026-11-08

Mac 0.9.38 is installed. Integrated source is shared 0.7.27 / Mac 0.10.29. The installed build is the previously deployed 0.9.37 Sync v3 source plus this event fix and the native version change; it retains the existing custom theme schedule, Windows 0.6.160 feature baseline, frozen credential helper and embedded OAuth configuration. The integrated v4 host is still staged. Windows release 0.6.161 is unchanged.

## Cause and behavior

A Mac Control-primary click can deliver both `contextmenu` and `click`. The first opened task details; the second entered the generic Control multi-selection branch and cleared the detail ID. The panel therefore appeared briefly and closed.

Task rows now capture Mac Control-primary clicks before descendant buttons or the row's selection handler. They use the existing save-before-open path and consume the event. Control double-click also stays in details rather than entering inline editing. This covers grouped/project rows and the shared task-row views. Completion, importance and D-Day controls cannot apply their ordinary click mutation during this secondary gesture. Mac Command-click and Windows Control-click retain multi-selection. Existing right-click and keyboard context access are unchanged.

The existing inline-submission guard coalesces paired events, saving an edited row once. A failed save keeps the editor available and prevents opening another task until an explicit retry succeeds.

## Validation

- The new regression failed on the original source at the follow-up Control click, then passed with the fix. A nonpersistent offscreen WKWebView also reproduced the failure against the preserved 0.9.37 web resources and passed against the exact 0.9.38 installation candidate.
- Five focused headless UI check groups passed on both integrated and deployed-source builds: either event order, child controls without writes, modifier/double-click behavior, inline save/failure/retry, and Windows selection. Nine existing context-detail UI check groups passed on integrated source, including other views, drafts, themes, Trash and restart.
- Native WKWebView checks passed for both event orders, completion/star/D-Day preservation, Control double-click, right-click and Shift-F10. This fixture uses synthetic events and data, a nonpersistent file-URL view and native delay responses to avoid background timer throttling. It does not open the user profile or move the pointer.
- All 473 integrated and 471 deployed-source unit tests, TypeScript and production web builds passed. The deployed build's native storage, rollback/restart, keep-both, settings, credential-boundary and signature suites passed.
- Actual installed settings showed 0.9.38, the existing connected account, the keep-both policy and a fresh synchronization timestamp with zero pending changes. The credential helper and embedded OAuth files are byte-identical to 0.9.37. No hosted migration or credential change occurred.

Before program exchange, Slate was normally quit and a consistent SQLite backup and the previous application were preserved privately. Database content hashes matched immediately before and after exchange.

During actual GUI inspection, an automation click unintentionally reordered projects. Inspection stopped; the app was normally quit again, an additional consistent backup was preserved, and a production mutation restored only the affected sort keys after exact current-value checks and validation on a database copy. Project business fields match the pre-update backup; restoration naturally advances their update timestamps. Tasks, sections and exact conflict archives match the original backup. The original alphabetic display mode was restored. Physical Control-click verification in the live profile is not claimed; the deterministic same-engine regression above is the behavioral evidence.

Reproduction commands, from the repository root after building the shared web resources:

```sh
node Slate/mac/tests/control-click-details-ui.mjs
node Slate/mac/tests/run-windows-port-ui.mjs ui-task-context-details.mjs
clang -fobjc-arc -framework Cocoa -framework WebKit \
  Slate/mac/tests/wk-control-click-smoke.m -o /private/tmp/slate-wk-control-click-smoke
/private/tmp/slate-wk-control-click-smoke "$PWD/Slate/windows/dist"
```

These UI fixtures use isolated synthetic stores. They do not verify native Windows execution or live two-device synchronization.
