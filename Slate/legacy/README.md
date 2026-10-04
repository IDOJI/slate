# Slate 버전 이력과 복원

Mac에서는 같은 저장소 루트에서 `zsh Slate/legacy/Save-Snapshot.sh`를 실행합니다. Windows 스크립트와 마찬가지로 커밋별 소스만 별도 ZIP으로 보관하고 기존 보관본을 덮어쓰지 않습니다.

앱 변경을 마칠 때 Slate 소스와 문서를 로컬 Git 커밋으로 저장하고, 이 폴더의 `Save-Snapshot.ps1`을 실행합니다. GitHub 업로드는 사용자가 명시적으로 업로드 또는 동기화를 요청한 경우에만 합니다. Git 커밋만으로 원격 서버에 업로드되지는 않습니다.

`snapshots/`에는 커밋별 Slate 소스 ZIP을, `history.jsonl`에는 버전·커밋·저장 시각·파일 경로를 보관합니다. 이 두 항목은 로컬 복원용으로 Git 추적에서 제외합니다. 실행 파일, 사용자 할 일 데이터, 계정 정보는 소스 이력에 포함하지 않습니다. 실제 할 일은 앱의 SQLite 백업과 Supabase 동기화로 관리합니다.

```powershell
git log --oneline -- Slate
powershell -NoProfile -ExecutionPolicy Bypass -File Slate/legacy/Save-Snapshot.ps1
```

복원하려면 원하는 ZIP을 **C:의 새 폴더**에 풀어서 해당 Windows 소스를 빌드하세요. 기존 소스와 데이터는 보존합니다. 소스 기록으로 복원할 수 있는 것은 앱 코드이며, 과거 할 일 내용은 별도의 데이터 백업이 필요합니다. GitHub에서 다른 노트북으로 가져올 이력은 업로드 요청 후 푸시된 커밋을 사용합니다.

초기 보관 버전: 0.6.24(화면 정리·설정 단축키 탭), 0.6.25(오늘 타임테이블에 미뤄진 할 일 표시).
