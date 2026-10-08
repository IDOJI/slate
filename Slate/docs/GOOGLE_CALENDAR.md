# Google Calendar 연결 · 읽기 전용 / 양방향

## 양방향 계정 연결 (Windows 0.6.51)

Google 일정 열에서 드래그로 시간 이동, 아래 손잡이로 길이 조절, 더블클릭·우클릭·Enter로 제목/내용/시간을 편집한다. 저장은 Google Calendar API로 즉시 보내며, Google에서 바꾼 일정은 앱 실행 중 1분마다, 앱 활성화 또는 새로고침 때 가져온다. 앱을 닫았거나 인터넷 연결이 없으면 동기화하지 못한다. 읽기 권한만 있는 캘린더는 수정할 수 없다.

반복 일정은 선택한 날짜의 occurrence ID만 수정한다. 반복 규칙, 참석자, 알림, 첨부, 화상회의 정보는 변경 대상에 넣지 않는다. 같은 일정을 다른 기기에서 먼저 수정하면 ETag / If-Match로 덮어쓰기를 거절하고 새로고침을 안내한다. 화면에서 하루 범위로 잘린 다일 일정과 종일 일정은 제목/내용만 편집한다. 새 Google 일정 생성·삭제와 반복 시리즈 전체 편집은 이번 버전에 포함되지 않는다. Slate로 가져온 별도 할 일은 Google 원본과 다른 항목이며 자동으로 서로 수정하지 않는다.

### 처음 연결하는 순서

1. [Google Cloud Console](https://console.cloud.google.com/)에 사용할 Google 계정으로 로그인하고 Slate용 프로젝트를 만든다.
2. API 및 서비스 → 라이브러리에서 **Google Calendar API**를 찾아 사용 설정한다.
3. **Google Auth Platform**에서 앱 이름을 Slate로 설정하고 연락처 이메일을 지정한다. 개인 Gmail 계정은 외부 사용자 유형을 사용하고, 테스트 중이라면 Audience의 테스트 사용자 목록에 본인 계정을 추가한다.
4. Clients → 클라이언트 만들기에서 앱 유형을 **데스크톱 앱**으로 선택한다. 웹 애플리케이션 클라이언트가 아니다.
5. 생성한 클라이언트의 JSON을 다운로드해 **C:의 일반 폴더**에 둔다. 이 파일을 채팅이나 GitHub에 올리지 않는다.
6. Slate 왼쪽 아래 설정 → 캘린더 → **양방향 수정 · Google 계정 연결**을 펼친다. **Desktop OAuth JSON 가져오기**로 다운로드한 파일을 선택한다.
7. **Google 계정 연결**을 누른 뒤 브라우저에서 사용할 계정으로 로그인하고 캘린더의 조회·수정 권한을 승인한다. Slate로 돌아오면 연결 상태를 확인한다.
8. 시간표 상단에서 수정할 캘린더를 선택한다. Google 일정 블록을 수정하고 Google Calendar 웹에서도 반영되는지 확인한다.

Google Cloud를 컴퓨터에 설치할 필요는 없다. 개인용 OAuth 앱의 테스트 상태에서는 Google 정책에 따라 연결 갱신 토큰이 만료되어 다시 연결이 필요할 수 있다. [설치 앱 OAuth 공식 안내](https://developers.google.com/identity/protocols/oauth2/native-app), [Calendar 초기 설정](https://developers.google.com/workspace/calendar/api/quickstart/nodejs?hl=ko)을 따른다.

### 저장·포팅 계약

OAuth JSON은 native에서 읽고 client ID/secret 및 토큰은 CurrentUser DPAPI로 암호화한다. 원본 파일은 소스에 복사하지 않으며, `client_secret*.json` / `google-oauth*.json`은 Git에서 제외한다. WebView는 토큰·비공개 iCal URL을 읽지 못한다. Supabase에는 Google 인증정보를 보내지 않는다. 다른 기기에서는 각 기기의 Google 연결을 따로 승인한다.

OAuth는 PKCE S256, 랜덤 loopback 포트, state 검사, 외부 브라우저를 사용한다. 계정 표시용 openid/email, 캘린더 목록 조회와 이벤트 수정 scope를 요청한다. `google.update({calendarId,eventId,etag,changes:{title?,notes?,start?,end?}})`는 native에서 owner/writer 권한과 원본 ETag를 재확인하고 필요한 필드만 PATCH한다. 실패 시 성공으로 표시하지 않고 원본을 다시 가져온다. 종료 시 진행 중인 Google 저장 요청을 기다린다. 비공개 iCal 연결은 보존하며 설정에서 기존 iCal 연결로 돌아갈 수 있다.

Mac/iPhone은 공유 편집 UI를 사용할 수 있지만 현재 native OAuth·Google API bridge가 구현되지 않아 이 Windows 업데이트만으로 양방향 연결을 사용할 수 없다. Mac은 Keychain 및 desktop loopback OAuth, iOS는 해당 플랫폼 OAuth 승인과 안전한 토큰 저장을 구현해야 한다. Google API와 동기화 간격·ETag 계약을 동일하게 적용한다.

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

현재 Mac native host는 iCal 다운로드를 아직 지원하지 않는다. 공유 ICS 파서와 시간표 UI를 재사용하고 `google.status`, `google.connect({url})`, `google.events({force})`, `google.calendars`, `google.disconnect` 계약을 구현한다. URL과 캐시는 Keychain 등 기기 보안 저장소에 두고 HTTPS 응답 크기·시간 제한을 동일하게 적용한다. iOS도 이 방식에서는 OAuth 없이 읽기 전용 연결이 가능하다.

0.6.33~0.6.50의 Windows runtime은 iCal만 사용했다. 0.6.51부터 OAuth를 명시적으로 연결할 수 있다. 이전 읽기 전용 OAuth 토큰은 수정 권한 재승인이 필요하며, JSON을 빌드에 포함하지 않는다.
