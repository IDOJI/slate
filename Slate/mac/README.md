# Slate Mac 0.7.1

Windows 0.6.50의 공유 시간표는 왼쪽 목록 배경을 구분하고, 항목에 카테고리·섹션 이름과 섹션별 색 띠를 표시합니다. 배치 블록도 같은 색을 사용합니다. Google Calendar는 비공개 iCal 주소로 연결하며 공유 파서는 반복·예외·종일·시간대를 처리하지만 Mac native 다운로드와 Keychain 저장은 아직 구현되지 않았습니다. [포팅 계약](../docs/GOOGLE_CALENDAR.md)을 참고하세요. Mac 재빌드 시 공유 UI 변경이 적용됩니다.

공유 화면 소스의 Windows 0.6.27 변경도 포함됩니다. 새 드래그 배치는 30분이며, 짧은 블록의 제목·시간과 현재 시각 표시 가독성을 개선했습니다. Mac 재빌드 시 적용됩니다.

공유 화면 소스에는 Windows 0.6.26의 타임테이블 디자인(간결한 할 일 행, 오늘·이전 항목 그룹, Google Calendar·할 일 두 열)이 반영되었습니다. Mac에서도 저장소 갱신 후 `build-app.sh`로 다시 빌드하면 적용됩니다. Mac 실행 파일은 Windows에서 빌드하거나 검증하지 않았습니다.

macOS 13 이상에서 실행되는 Slate 데스크톱 앱입니다. Windows 0.6.25의 React/TypeScript 화면과 도메인·Supabase 동기화 코드를 그대로 사용하고, Mac 전용 호스트만 Objective-C/AppKit/WKWebView/SQLite/Keychain으로 구현했습니다.

## 빌드

필요 도구:

- Xcode Command Line Tools의 clang
- Node.js 22.12 이상
- pnpm 11.19.0 이상

```zsh
cd Slate/mac
chmod +x build-app.sh
./build-app.sh
open release/Slate.app
```

스크립트는 Windows와 공유하는 TypeScript 테스트, 웹 빌드, 네이티브 릴리스 빌드, 임시 데이터베이스 자체 검사, 앱 번들 임시 서명을 순서대로 수행합니다. 결과는 `Slate/mac/release/Slate.app`입니다.

## 데이터와 Windows 동기화

서버·계정 연결과 실제 양방향 검증은 [온라인 동기화 안내](../docs/SYNC.md)를 따릅니다. 소스 업로드나 모의 서버 테스트 통과는 실제 계정 연결 완료를 뜻하지 않습니다.

- Mac 로컬 데이터: `~/Library/Application Support/Slate/slate.db`
- Mac 수동 백업: `~/Library/Application Support/Slate/backups/`
- 로그인 토큰과 설정: macOS Keychain의 `com.idoji.slate.settings`
- Windows와 같은 Supabase 프로젝트 URL, publishable/anon key, 이메일 계정으로 로그인하면 기존 `categories`, `sections`, `tasks`와 동기화됩니다.
- 로컬 변경과 outbox는 한 SQLite transaction에 저장됩니다. 서버 반영 확인 전에는 대기열을 지우지 않으며, ID·sort key·soft deletion·routine 예약 레코드를 Windows와 동일하게 보존합니다.

처음에는 테스트 계정이나 백업된 데이터로 양방향 수정을 확인한 뒤 실제 계정에 연결하세요. Supabase에는 `windows/supabase/schema.sql`의 schema version 3이 적용되어 있어야 합니다.

## 현재 차이

- 일반 할 일, 섹션, 카테고리, 루틴, 시간표, D-Day, 테마, 휴지통, SQLite 백업, Supabase 동기화는 Mac에서 사용할 수 있습니다.
- 키보드 단축키는 Control과 Command를 모두 인식합니다. 화면 도움말의 표시는 아직 Windows 기준 `Ctrl`입니다.
- `Command + Q`는 진행 중인 로컬 저장을 마친 뒤 Slate를 정상 종료합니다.
- Google Calendar OAuth는 Mac판에서 아직 지원하지 않습니다. 이 제한은 로컬 할 일과 Supabase 동기화를 막지 않습니다.
- App Store 배포용 Developer ID 서명·공증은 포함하지 않았습니다. 로컬 빌드는 ad-hoc 서명됩니다.
- ad-hoc 앱 업데이트 뒤 macOS가 기존 Keychain 항목 접근을 거부할 수 있습니다. 이 경우 키체인 접근 앱에서 `com.idoji.slate.settings` 항목의 접근 제어를 확인하고 `/Applications/Slate.app`을 허용한 뒤 다시 실행합니다. 항목 삭제, 토큰 평문 복사 또는 모든 앱 허용은 하지 않습니다. 지속적인 배포에는 안정적인 Developer ID 서명이 필요합니다.

## 자체 검사

`build-app.sh`가 앱 번들의 실행 파일에 `--self-test`를 전달해 자동 실행합니다.

이 검사는 임시 폴더에서 schema 생성, task mutation, outbox 조회·ack, SQLite backup을 검증하며 실제 사용자 데이터에 접근하지 않습니다.

공유 테마(Windows 0.6.49)는 25개 신화 인물별 배경·사이드바·보조색과 SVG 상징을 구분합니다. 아르테미스·아레스·헤파이스토스·하데스·닉스는 어두운 테마이며, 시간표 섹션 색도 테마 팔레트를 사용합니다. 기존 ThemeId와 로컬 설정 계약은 유지됩니다.

Windows 0.6.49 공유 편집창의 카테고리 목록과 이동 위치의 카테고리 그룹은 이름순(한글 가나다 / 영문 알파벳)으로 표시합니다. 저장된 사이드바 순서와 섹션 순서는 유지됩니다.

Windows 0.6.49의 공유 Google 설정 UI는 주소 검증·접이식 안내·연결 상태 카드와 시간표의 동기화 상태를 공유합니다. Mac에서 실제 iCal 다운로드/Keychain 저장은 여전히 native bridge 구현이 필요합니다. UI 개선만으로 Mac 연결 지원을 주장하지 않습니다.

Windows 0.6.49 공유 UI에서 좌측 Time Table을 누르면 오늘 날짜와 현재 시간대로 이동합니다. 한 번 사용한 진입 요청은 비워 캘린더에서 선택한 날짜 및 뒤로/앞으로 이동 날짜는 유지합니다.

Windows 0.6.50 공유 시간표의 기본 목록은 오늘 미배치이며 전체 탭은 제거되었습니다. 예정일·마감일이 선택 날짜인 미완료 미배치 항목을 표시하고, 지난 항목은 이전 미완료에서 확인합니다. 다른 날짜에는 이 날짜 미배치로 표시합니다.

Windows 0.6.51은 Google OAuth/API 양방향 편집, 사이드바 테마 설정 진입, 영어 테마 설명을 추가합니다. 공유 UI만으로 Mac OAuth 연결은 지원되지 않습니다. Keychain과 Google bridge의 연결/토큰 갱신/ETag 수정 요청을 구현하고, [Google 포팅 계약](../docs/GOOGLE_CALENDAR.md)을 따릅니다.
