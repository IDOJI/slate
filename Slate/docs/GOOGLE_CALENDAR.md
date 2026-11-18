# Google Calendar — Windows / Mac implementation notes

현재 Windows 0.6.166과 Mac 0.9.42에서는 각 캘린더의 일정이 조회 전용입니다. Google 일정 관리는 원본 캘린더에서 합니다. 아래의 양방향 편집 설명은 이전 버전 이력입니다. [현재 사용 방법](GOOGLE_CALENDAR_READONLY.md).

Windows upstream notes and Mac implementation notes are both retained below. Historical installation statements apply to the date/version stated. Current source/deployment status is in [MAC_WINDOWS_MERGE_20261031.md](MAC_WINDOWS_MERGE_20261031.md).

# Google Calendar 연결 · 읽기 전용 / 양방향

## Windows 0.6.95: 주소 붙여 넣기로 연결

설정 → 캘린더의 기본 화면에서 **비공개 iCal 주소 → 연결**을 사용합니다. Google Calendar 웹의 설정 → 내 캘린더의 설정 → 사용할 캘린더 → 캘린더 통합 → **iCal 형식의 비공개 주소**를 복사해 앱에 직접 붙여 넣습니다. 채팅·GitHub에 주소를 붙이지 않습니다. 설정 화면에 접을 수 있는 안내와 Google Calendar 설정 열기 버튼이 있습니다.

주소 방식은 Google에서 작성한 고정·반복 일정을 Slate 시간표로 가져오는 읽기 전용 동기화입니다. 앱 실행·활성화, 실행 중 5분 간격 및 ‘지금 동기화’로 확인합니다. Google 피드 제공 시차가 있으므로 실시간 변경 반영을 보장하지 않습니다. 기존 OAuth 계정 편집은 ‘양방향 편집 · Google 계정’에서 별도로 사용할 수 있습니다.

GitHub의 `mac/installed-0.9.22` 및 `main`을 확인했습니다. Mac도 동일한 공유 UI의 iCal 주소 연결과 Keychain 저장을 구현하며, OAuth 설정 오류가 주소 연결을 막지 않도록 상태를 분리합니다. Windows에 같은 오류 분리와 연결 성공 후 OAuth 취소를 반영했습니다. 공유 UI의 주소 입력을 기본 화면으로 복원했으며 Windows에서 빌드·검증합니다. 기존 Mac 설치 앱의 실제 계정 연결 여부는 이 코드 확인으로 판정하지 않습니다.

## Windows 0.6.79 계정 기능

Windows 네이티브 연결 코드도 Mac 설치 기준과 같은 Google 일정 생성·조건부 수정/삭제·여러 캘린더 표시·증분 갱신을 지원합니다. 반복 일정은 조회하며 직접 수정은 Google Calendar에서 합니다. 이전 iCal 연결은 읽기 전용으로 유지됩니다.

실제 Google 로그인에는 Desktop OAuth 설정과 사용자 동의가 필요합니다. 배포 시 C:의 JSON을 `build.ps1 -GoogleOAuthJson <path>`로 포함하거나, `SLATE_DEVELOPER_SETTINGS=1`로 실행해 설정의 개발자 영역에서 가져옵니다. 이 Windows 빌드에는 새 OAuth JSON을 임의로 추가하지 않았으며 실제 계정 변경은 검증 범위에 포함되지 않습니다.

토큰은 Windows Credential Manager에 기기/프로필별로 저장합니다. 기존 DPAPI 토큰이 있으면 원본을 보존한 채 안전하게 이전하며, OAuth 설정과 iCal 주소는 기존 DPAPI 저장 경로를 유지합니다. 합성 계정·일정으로 오프라인 검사 35개를 통과했고 실제 Google 일정은 시험용으로 생성·수정·삭제하지 않았습니다. Supabase v4 서버 변경과는 독립된 기능입니다.

## 이전 양방향 계정 연결 (Windows 0.6.51 / Mac 0.9.0)

Google 일정 열에서 드래그로 시간 이동, 아래 손잡이로 길이 조절, 더블클릭·우클릭·Enter로 제목/내용/시간을 편집한다. 저장은 Google Calendar API로 즉시 보내며, Google에서 바꾼 일정은 앱 실행 중 1분마다, 앱 활성화 또는 새로고침 때 가져온다. 앱을 닫았거나 인터넷 연결이 없으면 동기화하지 못한다. 읽기 권한만 있는 캘린더는 수정할 수 없다.

반복 일정은 선택한 날짜의 occurrence ID만 수정한다. 반복 규칙, 참석자, 알림, 첨부, 화상회의 정보는 변경 대상에 넣지 않는다. 같은 일정을 다른 기기에서 먼저 수정하면 ETag / If-Match로 덮어쓰기를 거절하고 새로고침을 안내한다. 화면에서 하루 범위로 잘린 다일 일정과 종일 일정은 제목/내용만 편집한다. Google 일정 삭제와 반복 시리즈 전체 편집은 포함되지 않는다. Slate로 가져온 별도 할 일은 Google 원본과 다른 항목이며 자동으로 서로 수정하지 않는다.

Mac 0.9.0에서는 시간표에 배치한 Slate 할일을 선택하고 **Google로 보내기**로 선택한 캘린더에 새 일정을 만들 수 있다. 이 버튼은 owner/writer 캘린더 및 생성 지원 host에서만 표시한다. task ID 기반의 결정적 event ID로 중복 생성을 방지하며, 이미 보낸 일정은 읽기만 하고 자동으로 덮어쓰지 않는다. 이후에는 Google 일정 열에서 원본을 수정한다. 원본 Slate 할일과 Google 일정은 별개이며 제목·완료 여부의 자동 쌍 연결은 아니다. Windows 0.6.59는 원본 Google 일정 편집을 지원하지만 이 생성 기능은 아직 제공하지 않는다.

### 처음 연결하는 순서

1. [Google Cloud Console](https://console.cloud.google.com/)에 사용할 Google 계정으로 로그인하고 Slate용 프로젝트를 만든다.
2. API 및 서비스 → 라이브러리에서 **Google Calendar API**를 찾아 사용 설정한다.
3. **Google Auth Platform**에서 앱 이름을 Slate로 설정하고 연락처 이메일을 지정한다. 개인 Gmail 계정은 외부 사용자 유형을 사용하고, 테스트 중이라면 Audience의 테스트 사용자 목록에 본인 계정을 추가한다.
4. Clients → 클라이언트 만들기에서 앱 유형을 **데스크톱 앱**으로 선택한다. 웹 애플리케이션 클라이언트가 아니다.
5. 생성한 클라이언트의 JSON을 다운로드해 Windows에서는 **C:의 일반 폴더**, Mac에서는 **다운로드 폴더**에 둔다. 기존 Windows용 Desktop JSON이 있으면 Mac으로 안전하게 옮겨 선택할 수 있다. 이 파일을 채팅이나 GitHub에 올리지 않는다.
6. Slate 왼쪽 아래 설정 → 캘린더 → **양방향 수정 · Google 계정 연결**을 펼친다. **Desktop OAuth JSON 가져오기**로 다운로드한 파일을 선택한다.
7. **Google 계정 연결**을 누른 뒤 브라우저에서 사용할 계정으로 로그인하고 캘린더의 조회·수정 권한을 승인한다. Slate로 돌아오면 연결 상태를 확인한다.
8. 시간표 상단에서 수정할 캘린더를 선택한다. Google 일정 블록을 수정하고 Google Calendar 웹에서도 반영되는지 확인한다.

Google Cloud를 컴퓨터에 설치할 필요는 없다. 개인용 OAuth 앱의 테스트 상태에서는 Google 정책에 따라 연결 갱신 토큰이 만료되어 다시 연결이 필요할 수 있다. [설치 앱 OAuth 공식 안내](https://developers.google.com/identity/protocols/oauth2/native-app), [Calendar 초기 설정](https://developers.google.com/workspace/calendar/api/quickstart/nodejs?hl=ko)을 따른다.

### 저장·포팅 계약

OAuth JSON은 native에서 읽고 client ID/secret 및 토큰은 Windows의 CurrentUser DPAPI 또는 Mac의 Keychain으로 보호한다. Mac OAuth 정보는 `google.oauth.v1` 단일 항목에 저장하고 generic settings bridge에서의 접근을 차단한다. 원본 파일은 소스에 복사하지 않으며, `client_secret*.json` / `google-oauth*.json`은 Git에서 제외한다. Google 토큰을 상태 응답에 반환하지 않으며 Supabase에도 보내지 않는다. 다른 기기에서는 각 기기의 Google 연결을 따로 승인한다.

OAuth는 PKCE S256, 랜덤 loopback 포트, state 검사, 외부 브라우저를 사용한다. 계정 표시용 openid/email, 캘린더 목록 조회와 이벤트 수정 scope를 요청한다. `google.update({calendarId,eventId,etag,changes:{title?,notes?,start?,end?}})`는 native에서 owner/writer 권한과 원본 ETag를 재확인하고 필요한 필드만 PATCH한다. 실패 시 성공으로 표시하지 않고 원본을 다시 가져온다. 종료 시 진행 중인 Google 저장 요청을 기다린다. 비공개 iCal 연결은 보존하며 설정에서 기존 iCal 연결로 돌아갈 수 있다.

Mac 0.9.0은 native desktop loopback OAuth와 Google API bridge를 구현한다. 외부 브라우저 승인, 자동 토큰 갱신, 캘린더 권한 재확인, 8 MiB·20초 제한, 응답/인증 오류 정보 비노출, 리디렉션 차단을 적용한다. Mac의 ‘연결 해제’는 이 기기의 토큰만 비우고 iCal 연결과 기존 일정을 유지한다. Google 계정에 남은 승인도 없애려면 Google 계정의 타사 연결 관리에서 직접 해제한다. iPhone native host는 아직 미구현이다.

실제 계정의 초기 설정과 승인 전에는 Google 원격 양방향 연결이 완료된 상태가 아니다. 자동 검사는 가짜 API 응답과 별도 SQLite 프로필을 사용하며 실계정 일정은 수정하지 않는다.

## 비공개 iCal 연결 (기존 읽기 전용)

Slate 0.6.33부터 Google Calendar는 **비공개 iCal 주소**로 연결한다. Google Cloud 프로젝트·OAuth 클라이언트·Google 로그인은 필요하지 않다. Windows 설정 → 캘린더에 주소를 붙여 넣고 연결한다. 계정이 관리되는 직장/학교 캘린더는 관리자가 비공개 주소를 제공하지 않을 수 있다.

## 주소 찾기

Google Calendar 웹 → 설정 → 내 캘린더의 설정 → 사용할 캘린더 → 캘린더 통합 → **iCal 형식의 비공개 주소**를 복사한다. 공개 주소나 공유 페이지 주소는 받지 않는다. 주소를 채팅·소스 파일에 붙이지 않고 앱의 설정에 직접 입력한다.

[Google 공식 안내](https://support.google.com/calendar/answer/37648?hl=ko)는 이 주소를 본인만 알고 있어야 하며 유출 시 재설정하도록 안내한다.

## 동작

- 연결은 ICS를 먼저 다운로드해 확인한 뒤 저장한다. 잘못된 주소·다운로드 실패는 기존 연결을 교체하지 않는다.
- 0.6.48 설정은 설명 한 줄, 주소 입력창 오른쪽 연결 버튼과 펼쳐 보는 주소 찾기 안내로 구성한다. 유효한 Google 비공개 URL일 때만 연결이 활성화되며 native에서도 다시 검증한다. 연결 후 입력창은 숨기고 캘린더 이름·마지막 동기화·지금 동기화·주소 변경·연결 해제를 표시한다. 시간표와 설정이 같은 hook 상태를 사용해 파싱/다운로드 오류와 새 동기화 시각을 함께 반영한다.
- 주소 입력은 가려지고 성공 후 입력값을 비운다. 캘린더 이름·연결 상태·마지막 가져오기 시간을 표시한다. 주소를 다시 화면으로 반환하지 않는다.
- 한 개의 Google 캘린더를 연결한다. 다른 캘린더를 보려면 주소를 변경한다.
- 시간표 날짜 변경은 최근 5분 이내 캐시를 재사용한다. 5분마다 및 앱 재활성화 때 확인하고, 새로고침은 즉시 다시 다운로드한다. Google의 ICS 제공 지연 때문에 실시간 반영을 보장하지 않는다.
- 원격 일정은 Google Calendar 열의 읽기 전용 블록으로 표시한다. 선택한 일정을 Slate 할 일로 가져오면 로컬 항목만 만든다. Google 일정 생성·수정·삭제 요청은 없다.
- 연결 해제는 이 기기의 iCal 주소와 캐시만 비운다. Google Calendar의 비공개 주소 자체를 무효화하거나 Google 일정을 지우지 않는다. 이미 가져온 Slate 할 일도 유지한다.

## 구현과 저장

Windows `IcalCalendarService`는 HTTPS `calendar.google.com/calendar/ical/.../private-.../basic.ics`만 받는다. 리디렉션·로컬 주소·다른 호스트는 받지 않는다. 응답은 최대 8 MiB, 제한 시간 20초이며 HTML과 비캘린더 응답을 거절한다. 원격 오류에 비공개 URL을 포함하지 않는다.

주소와 ICS 캐시는 `google.ical`이라는 로컬 settings 값으로 CurrentUser DPAPI 암호화 저장한다. 상태 응답은 URL을 포함하지 않으며, Supabase 동기화 대상인 카테고리·섹션·할 일에는 저장하지 않는다. Git 소스 ZIP에도 실제 주소/캐시는 들어가지 않는다. 다른 기기에서는 비공개 주소를 별도로 연결한다.

공유 TypeScript `icalCalendar.ts`는 [ical.js](https://github.com/kewisch/ical.js)를 사용한다. `RRULE`, `RDATE`, `EXDATE`, `RECURRENCE-ID`, 취소된 occurrence, 종일·자정 경계, Google VTIMEZONE을 처리한다. occurrence ID는 UID와 원래 recurrence ID로 유지한다. 지나치게 큰 피드는 명시적인 오류를 표시한다 (VEVENT 최대 20,000개, 반복 계산 최대 200,000회, 하루 결과 최대 5,000개). 해석할 수 없는 시간대를 조용히 다른 시간대로 처리하지 않는다.

## Mac / iPhone 포팅

Mac은 공유 ICS 파서와 시간표 UI를 재사용한다. `mac/native/SlateIcal.h`에서 HTTPS Google 비공개 URL만 허용하며 리디렉션을 차단한다. 응답은 최대 8 MiB·20초로 제한하고 UI 밖 직렬 큐에서 다운로드한다. URL과 캐시는 Keychain에만 저장하며 Google 상태 응답에는 URL을 반환하지 않는다. 연결 실패 시 기존 캐시를 유지하고 연결 해제는 이 기기의 캐시만 비운다. `google.calendars`는 Windows와 같은 `{items:[...]}` 형태이다. Mac 0.9.0의 `SlateGoogle.h`는 iCal/OAuth 선택과 `google.oauth.configure/connect/cancel`, `google.useIcal`, `google.update`, `google.push`를 제공한다. 실제 계정 연결은 사용자의 Desktop OAuth JSON과 Google 승인이 필요하며 자체 검사와 구분한다.

Mac은 자동 Keychain 인증 UI를 차단한다. 접근 거부는 실행 중 캐시하여 주기적 새로고침이 비밀번호 창을 반복 생성하지 않게 한다. 허용 목록의 일반 UI 및 캘린더 선택·연결 방식은 소유자 전용 `preferences.plist`에 원자적으로 저장하며, 이미 접근 가능한 이전 Keychain 설정만 복사하고 원본은 삭제하지 않는다. OAuth 토큰·iCal 주소·Supabase 로그인 정보는 Keychain에 남긴다. 기존 항목의 ACL, 서명 인증서, 모든 앱 허용은 변경하지 않는다. ad-hoc 업데이트 후 잠긴 기존 인증정보는 접근을 따로 복구해야 하며, 정상적인 장기 배포에는 안정적인 서명·공증이 필요하다.

## Mac 자동 검증

공유 TypeScript 검사 205개, 네이티브 Google 오프라인 검사 43개, Mac bridge 화면 검사 7개와 기존 설정 보안 검사를 통과했다. `mac/native/SlateGoogleTests.h`는 가상 설정·가상 HTTPS 응답과 loopback만 사용하여 PKCE/state, 승인·취소, 토큰 갱신, 페이지 제한, 권한/ETag, PATCH 보존, 중복 생성, 저장 실패 및 인증 UI 차단을 확인한다. `mac/tests/google-ui.mjs`는 별도 headless 브라우저와 가상 Mac bridge로 편집·원격 새로고침·생성·충돌·읽기 전용·종료 대기를 확인한다. 실제 Keychain 항목이나 사용자 데이터베이스, Google 계정 일정은 테스트에 쓰지 않는다.

0.6.33~0.6.50의 Windows runtime은 iCal만 사용했다. 0.6.51부터 OAuth를 명시적으로 연결할 수 있다. 이전 읽기 전용 OAuth 토큰은 수정 권한 재승인이 필요하며, JSON을 빌드에 포함하지 않는다.


---

# Mac implementation and earlier shared notes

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
