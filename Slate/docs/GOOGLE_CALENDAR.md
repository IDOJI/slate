# Google Calendar 양방향 연동

## 현재 소스 · Mac 0.10.10 / 공유 UI 0.7.9

설치된 Mac은 Sync v3 기준에 이 기능만 backport한 0.9.20 / 공유 UI 0.6.77이다. 통합 소스의 staged Sync v4 서버 배포 조건은 별도로 유지한다.

0.9.20 삭제 응답성: 원격 DELETE 성공 응답을 확인한 즉시 해당 일정만 화면에서 제거하고 편집창을 닫는다. 전체 캘린더 재조회는 백그라운드 작업이며 편집창 완료를 지연시키지 않는다. 삭제 실패는 목록·편집창을 보존하고 재조회 없이 원래 오류를 즉시 보여준다. 삭제 응답 전 종료는 기다리되 확인 이후의 백그라운드 읽기는 종료를 막지 않는다. 별도 삭제 중 문구와 기존 권한·반복·ETag 검사는 유지한다. 지연된 삭제·멈춘 재조회·재조회 오류·삭제 충돌·중복 클릭·정상 종료를 포함한 Google 모의 UI 13개를 통과했다. 실제 사용자 일정을 시험 삭제하지 않았다.

Google Calendar를 일정 원본으로 사용한다. 각 기기가 Google API에 직접 연결하며, 별도의 Slate 캘린더 서버나 Supabase를 거치지 않는다. Slate 할일 동기화와 Google 일정 동기화는 별개다.

- 시스템 브라우저, PKCE S256, 랜덤 IPv4 loopback 포트, state 검증, 3분 승인 제한을 사용한다.
- 권한: openid, email, calendar.events, calendar.calendarlist.readonly.
- 계정·연결 상태, 캘린더별 표시 선택, 자동 동기화, 마지막 동기화 시각, 수동 동기화를 설정에서 제공한다.
- 시간표의 Google 일정 추가로 일반/종일 일정을 생성한다. 일반 일정은 드래그·길이 조절·제목/설명 편집·삭제가 가능하다. 삭제는 편집창에서 한 번 더 확인한다.
- 반복 일정은 Google의 singleEvents 확장 결과를 표시하되 **개별 수정/삭제와 시리즈 편집은 후속 단계**다. UI와 native 양쪽에서 차단한다.
- 종일·여러 날짜에 걸친 기존 일정은 제목/설명만 편집한다. 첫 버전의 새 종일 일정은 하루이며, 종료 날짜는 배타적 다음 날이다.
- 읽기 전용 캘린더는 표시만 한다. native도 매 쓰기 전 calendarList accessRole을 재확인한다.
- 새 일정은 안정적인 request ID, 할일 보내기는 task ID 기반 event ID로 중복 생성을 방지한다. POST 재시도의 409는 Slate 식별 태그가 같은 기존 일정만 반환하며 절대 덮어쓰지 않는다.
- PATCH와 DELETE는 원본 ETag를 확인한 뒤 If-Match를 보낸다. HTTP 412는 명시적 충돌 오류이며 사용자 입력을 남긴다.
- 참석자·반복 규칙·회의·알림 필드는 변경하지 않고 sendUpdates=none을 사용한다. 초대 메일 발송 기능은 없다.
- 오프라인 편집/대기열은 제공하지 않는다. 실패한 쓰기는 성공으로 표시하지 않으며, 실제 원격 반영 여부가 불명확한 생성 재시도는 같은 request ID를 쓴다.
- 앱 종료는 진행 중인 Google 저장과 캘린더 설정 저장을 기다린다.

## 일반 사용자 연결

개발자가 OAuth 설정을 포함한 앱을 배포해야 한다. 사용자는 **설정 → 캘린더 → Google 계정 연결**에서 시스템 브라우저로 로그인·권한 승인만 하면 된다. 각 기기에서 같은 계정을 따로 연결한다. 연결 해제는 해당 기기의 토큰만 비우며 다른 기기의 승인을 revoke하지 않는다.

OAuth 설정이 없는 개발 빌드는 연결 버튼을 비활성화하고 로그인 설정을 포함한 앱 업데이트가 필요하다고 표시한다. 일반 설정에는 Cloud/JSON 준비 절차를 노출하지 않는다. SLATE_DEVELOPER_SETTINGS=1 환경 변수로 실행했을 때만 캘린더의 개발자 설정에 Desktop OAuth JSON 가져오기를 표시한다. 비공개 iCal은 별도의 고급·읽기 전용 옵션이다.

## 개발자 OAuth 준비 및 패키징

1. Google Cloud에서 프로젝트 생성, Google Calendar API 활성화.
2. Google Auth Platform에서 Slate 앱·지원 이메일·연락 이메일 설정. 개인 Gmail은 External, 테스트 상태라면 사용자 이메일을 테스트 사용자에 추가한다.
3. Desktop app 유형 OAuth 클라이언트를 생성하여 JSON 다운로드. Web application 클라이언트는 지원하지 않는다.
4. 파일을 저장소 밖에 보관하고 다음 빌드 입력으로 지정한다. 실제 파일·토큰·계정 자료는 Git에 올리지 않는다.

Mac:
```sh
SLATE_GOOGLE_OAUTH_JSON=/absolute/private/path/desktop-oauth.json \
SLATE_SIGNING_IDENTITY=<existing-certificate-sha1> SLATE_SKIP_INSTALL=1 \
zsh Slate/mac/build-app.sh
```

Windows (C: 아래 빌드):
```powershell
.\Slate\windows\build.ps1 -GoogleOAuthJson C:\Private\desktop-oauth.json
```

두 빌드는 SLATE_GOOGLE_OAUTH_JSON 환경 변수도 지원한다. Mac은 서명된 Resources/GoogleOAuth.json, Windows는 Slate.GoogleOAuth manifest resource로 포함한다. Desktop 클라이언트 구성은 설치 앱에서 추출 가능하며 서버용 비밀로 간주하지 않는다. 실제 사용자 토큰은 포함하지 않는다. 개발자 가져오기 설정이 배포 기본값보다 우선한다.

Google Cloud 접근에 계정 2단계 인증을 요구할 수 있다. 계정 소유자가 직접 완료해야 한다. 외부 사용자 대상 Testing 앱의 캘린더 권한 refresh token은 7일 만료 정책의 대상이다. 정식 배포 전 OAuth 게시·민감 권한 검증 및 앱 정보 요구사항을 확인해야 한다.

## 증분 동기화 계약

- 실행 시 전체 초기화. 자동 동기화 사용 시 앱 활성화 및 60초 주기, 수동 동기화는 스위치와 무관하게 동작한다.
- google.changes는 singleEvents=false, showDeleted=true인 **반복을 확장하지 않은 변경 피드**다. syncToken에 금지된 timeMin/timeMax/orderBy 등을 섞지 않는다.
- 모든 페이지의 nextPageToken을 소비한 뒤 마지막 nextSyncToken을 얻는다. HTTP 410은 한 번 전체 피드로 복구한다.
- 변경이 있거나 표시 날짜가 달라지거나 강제 새로고침이면 google.events에서 해당 날짜의 singleEvents=true 결과를 다시 읽는다. 삭제·반복 예외도 Google의 현재 결과에 맞춰 사라진다.
- 변경이 없으면 날짜 화면의 기존 projection을 재사용한다. 초기 대형 피드는 100페이지, 날짜 조회는 native의 기존 10페이지/10,000항목 제한을 적용하며 잘린 결과를 성공으로 숨기지 않는다.
- 계정·캘린더별 체크포인트와 날짜 projection은 **실행 중 메모리 캐시**다. 재시작 시 토큰 로그인은 유지하지만 일정 피드는 다시 초기화한다. 오프라인 캐시·백그라운드 종료 상태 동기화는 아니다.
- 피드와 날짜 조회가 모두 성공했을 때만 체크포인트를 전진시킨다. 실패 시 이전 체크포인트를 유지한다. 연결 해제는 캐시와 진행 중 응답을 무효화한다.
- google.calendarIds(JSON 배열), google.calendarId(기본 생성 대상), google.autoSync는 기기별 일반 설정이다. 계정 토큰이나 서버 동기화 데이터에 포함하지 않는다.

## 자격 증명과 오류

Mac은 기존 고정 서명 XPC credential helper를 통한 Keychain의 google.oauth.v1 한 항목에 OAuth config/token/account를 저장한다. helper를 다시 빌드하거나 서명하지 않는다. 자동 인증 UI 차단 및 접근 거부 캐시는 유지한다.

Windows는 프로필별 Windows Credential Manager generic credential에 OAuth 토큰을 저장한다. 이전 DPAPI google.tokens는 자격 증명 항목이 없을 때만 복사하고 검증하며 원본은 복구용으로 유지한다. 연결 해제는 빈 자격 증명을 남겨 이전 토큰이 자동 부활하지 않게 한다. Credential Manager 쓰기 실패/용량 초과는 연결 오류로 처리하며 평문 파일로 우회하지 않는다. 개발자 client config와 이전 계정 메타데이터는 기존 DPAPI 저장소를 유지한다.

토큰은 WebView 응답, 로그, Git, Supabase로 내보내지 않는다. 인증 만료/권한 부족/네트워크 오류/ETag 충돌을 구분해 보여준다. native HTTPS는 허용된 Google 호스트만 사용하고 리디렉션을 따르지 않는다.

## 비공개 iCal · 고급 읽기 전용

Google Calendar 웹 → 설정 → 캘린더 통합에서 iCal 형식의 비공개 주소를 가져온다. 공개 주소/공유 페이지는 지원하지 않는다. Google HTTPS 호스트, private 경로, 8 MiB/20초 제한을 검증하며 URL은 가려지고 연결 성공 후 입력창에서 지워진다.

iCal은 한 캘린더만 지원하고 자동 동기화는 5분 주기다. ICS 제공 지연이 있으므로 실시간 반영을 보장하지 않는다. 공유 ical.js 파서는 반복/예외/종일/시간대를 해석한다. 주소·캐시는 기존 플랫폼 암호화 저장소에 남고, 읽기 전용 연결이나 Slate 할일로 가져오기는 원본 Google 일정을 수정하지 않는다.

## 검증 범위

공유 단위 검사, Mac native 모의 API/loopback 검사, headless Mac bridge 화면 검사를 실행한다. Windows native 검사는 Windows에서 tests/run-google-offline.ps1로 별도 실행해야 한다. 이 Mac 환경에는 .NET Framework Windows 실행 환경이 없어 Windows 바이너리 실행을 검증하지 않았다.

실계정 검증은 별도다. 2026-10-09 계정 소유자가 2단계 인증을 완료했고 Calendar API 활성화·테스트 사용자 등록·Mac Desktop OAuth 클라이언트 준비를 확인했다. 저장소 밖의 개발자 구성을 서명 앱에 포함해 0.9.19를 설치했다. 실제 앱 연결 버튼으로 Google 계정 선택과 두 캘린더 권한 승인 화면까지 도달했으며 권한 승인은 사용자 확인 대기 중이다. Windows 전용 클라이언트와 설치 바이너리는 아직 준비·검증하지 않았다. 무료 체험·구독·결제를 신청하지 않았다. 실제 Mac ↔ Google ↔ Windows 왕복, 재시작 후 실제 refresh token, Google 웹 삭제 반영을 완료했다고 간주하지 않는다.

0.9.19 수정: 새 일반 설정 google.calendarIds/google.autoSync는 이전 Keychain 항목이 없으므로 frozen helper에 읽기를 요청하지 않는다. 원래 허용된 기존 설정만 이전 경로를 유지하며 토큰 보호·helper 허용 목록을 넓히지 않는다. 새 설정의 첫 읽기·저장·재시작에서 보안 저장소 호출 0회를 회귀 검사하고 실제 설치 화면의 초기 오류 해소를 확인했다. 설치 기준 공유 검사 283개, Google 모의 화면 10개, Mac Google 오프라인 54개 및 기존 no-prompt/credential/서명 검사가 통과했다.

## 공식 근거

- [설치 앱 OAuth와 PKCE](https://developers.google.com/identity/protocols/oauth2/native-app)
- [증분 동기화와 410 복구](https://developers.google.com/workspace/calendar/api/guides/sync)
- [events.list와 syncToken 제약](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)
- [ETag 조건부 변경](https://developers.google.com/workspace/calendar/api/guides/version-resources)
- [OAuth 토큰 만료 정책](https://developers.google.com/identity/protocols/oauth2)
