# Google Calendar 비공개 iCal 연결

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

0.6.30의 OAuth 구현 소스는 이전 이력과 호환성 검사용으로 남아 있으나 0.6.33 Windows runtime에서는 호출하지 않고 빌드에 OAuth JSON을 포함하지 않는다. 기존 OAuth 저장 값은 사용자 데이터 보존을 위해 건드리지 않는다.
