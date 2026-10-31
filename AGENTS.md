# Repository working agreement

- App source is organized as `<App>/windows`, `<App>/mac`, and `<App>/docs`.
- Before editing, inspect git status and fetch/pull only when it will not overwrite uncommitted work. Never force push or discard changes.
- After an authorized app feature change, run relevant checks, update version and shared feature/porting documentation, inspect the diff for personal data, then commit and push to this repository as requested by the owner. Report the commit and any push failure; do not claim sync if it failed.
- Preserve user databases, tokens, local profiles and backups. Never commit credentials, actual task data, executable builds or private Obsidian notes.
- Do not delete files. Preserve earlier artifacts. On Windows, use regular folders on C: and D: only. App development belongs under D:\github. Never access any other drive or follow a link into one.
- mac is currently a porting scaffold, not an implemented application. Preserve the Windows data and synchronization contract when adding Mac support.

## 앱 개발 위치와 동기화 규칙 (2026-10-29)

- 독립 앱 개발은 D:\github\<앱 이름>에서 수행한다. Obsidian 볼트 안에 앱 소스, 의존성, 빌드 결과, 실행본, 테스트 출력이나 백업을 생성하지 않는다.
- 작업 전 Git 상태와 원격 변경을 확인한다. 미커밋 작업을 덮어쓰지 않으며 강제 push나 변경 폐기를 하지 않는다.
- 앱 작업 완료 후 관련 검사와 문서 갱신을 마치고 해당 앱의 검토된 소스만 커밋·push한다. 원격 커밋 일치까지 확인한 경우에만 동기화 완료로 보고한다.
- 회사 매크로 원문, 실제 업무자료, 개인 데이터베이스, 인증정보와 로컬 실행·백업 자료는 업로드하지 않는다. _local 폴더는 로컬 보관 전용이다.
- C:와 D:의 일반 폴더만 접근한다. 다른 드라이브, UNC 경로 및 이를 우회하는 연결 폴더는 따라가지 않는다.
- 파일은 삭제하지 않는다. 이번 앱 이전에서만 사용자가 명시적으로 승인한 예외에 따라 복구를 검증한 중복·불필요한 Git 내부 객체와 임시 기록 파일을 정리한다. 이 예외를 앱 원본·노트·첨부파일 또는 향후 일반 삭제 권한으로 확대하지 않는다.
