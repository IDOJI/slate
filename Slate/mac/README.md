# Slate for macOS

Mac 0.9.45 및 통합 0.10.38은 기존 로컬 대기열을 보존하고 Sync v4 변경분을 받는다. [서버 적용 순서](../docs/SYNC.md).

공용 소스 **Mac 0.10.37 / Windows UI 0.7.35**에서는 새 루틴 카드에서 반복 주기, 완료 수와 남은 단계를 확인할 수 있습니다. [루틴](../docs/FEATURES.md#루틴).

공용 소스 **Mac 0.10.36 / Windows UI 0.7.34**에서 상단 시간표 옆의 책 아이콘으로 전용 공부 계획 화면을 엽니다. 과목별로 프로젝트·그룹을 지정해 회차를 저장하고, 같은 할 일을 시간표와 D-Day 타임라인에서도 편집할 수 있습니다. [공부 계획](../docs/FEATURES.md#공부-계획).

2026-11-19: Windows **0.6.162–0.6.166**의 Google 캘린더 변경을 Mac **0.9.42**와 통합 소스 **Mac 0.10.33 / 공유 UI 0.7.31**에 반영했습니다. Mac 0.9.42를 설치하고 재시작했으며 기존 할 일 동기화 v3와 대기 변경 0건을 확인했습니다. 캘린더 설정 공유는 기본값이 꺼짐이며 선택형 서버 SQL이 필요합니다. [이식 검증과 플랫폼 차이](../docs/MAC_UPDATE_20261119.md).

2026-11-12: Mac **0.9.41 is installed and restarted** with the task-date calendar’s keyboard explanation removed and a shorter popup. Settings verifies 0.9.41; task content and schedules are preserved, with zero pending sync changes. Integrated source is **shared UI 0.7.30 / Mac 0.10.32**. [Details](../docs/TASK_DATE_SHORTCUT.md).

2026-11-12: Mac **0.9.40 is installed and restarted** with **Command-Shift-C** to choose the selected task’s scheduled date. Settings verifies the version and shortcut; existing data, preferences and frozen credential helper are preserved, with zero pending sync changes. Integrated source remains **shared UI 0.7.29 / Mac 0.10.31**; the installed app retains Sync v3. [Behavior and verification](../docs/TASK_DATE_SHORTCUT.md).

2026-11-08: Mac **0.9.39** is installed with clearer keyboard text selection in task titles and memos. Selected text uses a solid theme emphasis fill with contrasting text, while the existing theme schedule and Sync v3 host are retained. Integrated source is **shared 0.7.28 / Mac 0.10.30**. [Contrast checks](../docs/TEXT_SELECTION_CONTRAST.md).

2026-11-08: Mac **0.9.38** fixes task details closing immediately after **Control-click**. Secondary clicks on completion, importance and D-Day controls inspect the task without changing it. Command-click on Mac and Control-click on Windows still select multiple tasks. Integrated source is **shared 0.7.27 / Mac 0.10.29**; the installed app retains Sync v3 and existing custom themes. [Fix and checks](../docs/MAC_CONTROL_CLICK.md).

Windows 0.6.161 now matches the installed Mac 0.9.37 keep-both policy on v3. No Mac application replacement or hosted migration is performed by this source update. Integrated source is Mac 0.10.28 / shared 0.7.26. [Windows rollout](../docs/WINDOWS_SYNC_KEEP_BOTH.md).

2026-11-08: **Mac 0.9.37 is installed** with Windows **0.6.160** features: Non-work timetable scope, important D-Days in the compact sidebar, atomic group creation, and toolbar carry-over with **Command-Shift-B**. The keep-both sync policy is active; 31 conflict pairs were preserved and the live pending queue reached zero. Integrated source is Mac **0.10.27 / shared 0.7.25**. [Deployment and checks](../docs/MAC_UPDATE_20261108.md).


2026-11-08: Mac **0.9.36** is prepared with a **keep both versions** sync policy. Detected divergent edits retain the server original and a separate local conflict copy, preserving notes, schedules, completion and Trash state. Integrated source is Mac **0.10.26 / shared 0.7.24**. Hosted v3 is unchanged; v4 remains staged. See [policy and verification](../docs/SYNC_KEEP_BOTH.md).

## Source and release branches

- `main`-based integrated sources: Mac 0.10.37 / shared UI 0.7.35. Sync v4 is staged and requires a separate server migration before deployment.
- `mac/installed-0.9.34`: Mac 0.9.34 / shared Windows UI 0.6.155, using Sync v3.
- `codex/windows-0.6.95`: Windows 0.6.166 source for the deployed Sync v3 service.

## Mac features

The Cocoa/WebKit host provides local SQLite storage, online task synchronization, calendar integration, native settings and standard app termination. Shared features include projects/groups, D-Day planning, time blocks, checklists, completion history, attachments and themes.

- Command-Q: quit after saving.
- Command-comma: settings.
- Command-[: toggle the timetable task panel. Option-[ remains an alias.
- Command-Shift-C: choose the selected task’s scheduled date with arrow keys and Enter.
- Command-click: add/remove a task from selection.
- Command-Up/Down: move selected tasks together, including across project sections.

Section headings use theme-specific secondary bands that remain distinct from task selection across all 26 palettes. PDF previews bundle their workers/fonts/codecs and include WebKit-compatible text and image decoding.

## Build and update

Requires macOS 13 or later, Xcode Command Line Tools, Node.js and the pinned pnpm dependencies. Run the build from a source checkout using `mac/build-app.sh` and a locally configured signing identity. Signing credentials and provider OAuth configuration are supplied locally and must not be committed.

Updates preserve the existing SQLite database, preferences, synchronization binding and frozen credential service. The build validates the existing signing environment and helper identity before producing a replacement. It does not automatically migrate the server or replace credential storage.

To prepare the next launch on an installed Mac, run `/usr/bin/python3 mac/install-on-quit.py /path/to/signed/Slate.app` from the Slate directory. A user LaunchAgent waits for the current instance to exit, swaps the verified bundles on the same volume, and keeps the previous bundle under the Slate Updates directory. The pending receipt moves from `queue/pending.plist` to the build’s `installed.plist` after verification. A later staged build can supersede a pending one.

## Validation

The current installed-source build passed 450 TypeScript tests, type checking, production bundling, native synthetic checks, and nonpersistent WKWebView shortcut/input/IME/modal protection tests. Integrated source passed 456 TypeScript tests, type checking, bundling and native synthetic checks. Windows native execution is verified separately on Windows.

See [merge notes](../docs/MAC_WINDOWS_MERGE_20261031.md), [architecture](../docs/ARCHITECTURE.md), [features](../docs/FEATURES.md) and [synchronization](../docs/SYNC.md).
