# My Apps

개인 앱의 소스와 플랫폼별 구현을 관리하는 비공개 저장소입니다.

- [Slate](Slate/README.md): Windows 0.6.11 소스, Mac 이식 안내.
- 실행 파일과 사용자 데이터는 Git에 포함하지 않습니다.

## 노트북을 바꿔 작업하기

처음에는 `git clone https://github.com/IDOJI/My_Apps.git`으로 복제합니다. GitHub 인증은 해당 기기에서 설정합니다.

작업 전 `git status`로 미커밋 변경을 확인하고, 변경이 없으면 `git pull --ff-only`로 최신 소스를 받습니다. 작업 후 테스트와 문서 갱신을 마치고 변경 파일을 명시적으로 `git add`하여 커밋·푸시합니다. 다른 노트북에서도 pull 후 해당 플랫폼 앱을 빌드해야 새 기능이 적용됩니다.

GitHub는 소스 코드 공유용입니다. 이미 설치된 앱이 자동 업데이트되지는 않습니다. Slate의 할 일 데이터는 기존 Supabase 동기화가 담당하며 Git에 데이터베이스를 넣지 않습니다.
