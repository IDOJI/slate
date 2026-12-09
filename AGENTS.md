# Repository working agreement

- The repository root contains `windows/`, `mac/`, `docs/`, and `legacy/`.
- Before editing, inspect git status and fetch/pull only when it will not overwrite uncommitted work. Never force push or discard changes.
- After an authorized app feature change, run relevant checks, update version and shared feature/porting documentation, inspect the diff for personal data, then commit and push to this repository as requested by the owner. Report the commit and any push failure; do not claim sync if it failed.
- Preserve user databases, tokens, local profiles and backups. Never commit credentials, actual task data, executable builds or private Obsidian notes.
- Do not delete files. Preserve earlier artifacts. On Windows, use ordinary directories on C: or D: for Slate.
- Preserve the shared data and synchronization contract across the Windows and Mac hosts.

## Slate 변경 이력

- 기능 수정이 끝나면 관련 검사와 버전·공유 문서 갱신 후 Slate 파일만 로컬 Git 커밋으로 저장한다. 다른 프로젝트의 변경은 포함하지 않는다.
- 기능을 수정하거나 다른 플랫폼으로 이식하면 [앱 개발 이력](docs/APP_DEVELOPMENT_HISTORY.md)에 해당 버전과 변경 사항을 기록한다. Windows와 Mac의 소스 반영, 빌드 검증, 설치 확인 상태를 각각 적는다.
- 저장소 루트에서 Windows는 `powershell -NoProfile -ExecutionPolicy Bypass -File legacy/Save-Snapshot.ps1`, macOS와 Linux는 `zsh legacy/Save-Snapshot.sh`를 실행해 복원용 소스 ZIP과 버전 기록을 보관한다. 기존 스냅샷은 덮어쓰거나 삭제하지 않는다.
- 사용자 요청에 따라 앞으로는 기능 수정 작업이 완료되면 검증·로컬 커밋·복원용 스냅샷 저장 후 현재 추적 브랜치에 GitHub push까지 진행한다. 원격과 충돌하면 강제 push하지 않고 변경을 보존한다. 원격 커밋 일치를 확인한 뒤 업로드 결과를 보고하며, 실패했으면 실패 사실을 알린다.
- 사용자 데이터, 계정 정보, 실행 파일과 빌드 출력은 Git에 추가하지 않는다. 할 일 데이터의 복원은 앱의 데이터 백업으로 수행한다.

- 사용자가 D:로 Slate를 이동했으므로, 이 앱의 실행·데이터·빌드·복원 작업은 C:와 D:의 일반 폴더를 허용한다. 다른 드라이브, UNC 경로 및 드라이브를 우회하는 연결 폴더에는 접근하지 않는다. 설치 경로는 작업 전에 확인하며 과거 C: 설치 경로를 고정해 사용하지 않는다.

## 앱 개발 위치와 동기화 규칙 (2026-10-29)

- 독립 앱 개발은 D:\github\<앱 이름>에서 수행한다. Obsidian 볼트 안에 앱 소스, 의존성, 빌드 결과, 실행본, 테스트 출력이나 백업을 생성하지 않는다.
- 작업 전 Git 상태와 원격 변경을 확인한다. 미커밋 작업을 덮어쓰지 않으며 강제 push나 변경 폐기를 하지 않는다.
- 앱 작업 완료 후 관련 검사와 문서 갱신을 마치고 해당 앱의 검토된 소스만 커밋·push한다. 원격 커밋 일치까지 확인한 경우에만 동기화 완료로 보고한다.
- 회사 매크로 원문, 실제 업무자료, 개인 데이터베이스, 인증정보와 로컬 실행·백업 자료는 업로드하지 않는다. _local 폴더는 로컬 보관 전용이다.
- C:와 D:의 일반 폴더만 접근한다. 다른 드라이브, UNC 경로 및 이를 우회하는 연결 폴더는 따라가지 않는다.
- 파일은 삭제하지 않는다. 이번 앱 이전에서만 사용자가 명시적으로 승인한 예외에 따라 복구를 검증한 중복·불필요한 Git 내부 객체와 임시 기록 파일을 정리한다. 이 예외를 앱 원본·노트·첨부파일 또는 향후 일반 삭제 권한으로 확대하지 않는다.
