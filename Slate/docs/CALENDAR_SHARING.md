# 기기 간 캘린더 설정 공유 — Windows 0.6.166

## 준비된 범위와 사용 순서

Windows 구현, 공통 TypeScript 모델·암호화 계약, 선택형 서버 SQL을 준비했다. 사용자 요청에 따라 Mac 빌드·설치·실기기 왕복 검증은 후속 작업으로 남긴다. 이 저장소의 Mac 소스 기준은 0.9.21이며 설치 기록 0.9.37과 다르므로 그대로 덮어쓰면 안 된다. 실제 Supabase 서버나 실제 사용자 캘린더에는 이번 작업에서 접근하지 않았다.

1. 기존 Slate Supabase 프로젝트의 SQL Editor에서 [calendar-sharing.sql](../windows/supabase/calendar-sharing.sql)을 검토하고 1회 적용한다. 새 프로젝트를 만들지 않는다. 기존 할일 스키마 v3와 레코드·RPC는 바꾸지 않는다. SQL은 재적용 가능하며 기존 행을 삭제하지 않는다. 앱이 SQL을 자동 실행하지 않는다.
2. Windows Slate를 0.6.166으로 재실행하고 설정 → 동기화에서 기존 Slate 계정에 로그인한다.
3. 설정 → 캘린더 → 기기 간 캘린더 공유에서 ‘이 기기에서 공유 시작’을 누른다. 기본값은 꺼짐이다. 비공개 주소를 복원할 수 있는 연결코드를 다른 사람에게 공개하지 않는다.
4. 호환되는 다른 기기에서 같은 Slate 프로젝트·계정에 로그인하고 연결코드를 한 번 입력한다. Mac에서는 후속 구현을 설치한 뒤 가능하다. 초기 연결 시 같은 캘린더는 공유 중인 설정을 우선하고, 해당 기기에만 있던 다른 캘린더는 보존한다.
5. 실행 중 자동 동기화하거나 ‘설정 지금 동기화’를 누른다. 캘린더 추가·연결 해제·표시·색상 변경은 연결된 기기에 반영된다. ‘이 기기에서 공유 중지’는 이 기기의 교환만 멈추고 연결된 캘린더와 공유 이력은 보존한다. ‘공유 재개’는 같은 코드를 재사용한다.

공유 대상은 비공개 iCal 주소, 연결 이름, 표시 여부, iCal의 Slate 표시색이다. OAuth 캘린더의 표시 선택도 교환하지만 Google OAuth 토큰·클라이언트 비밀·로그인 세션과 일정 내용·다운로드 캐시는 교환하지 않는다. Google 계정 방식은 각 기기에서 1회 승인이 필요하다. iCal만 사용하는 연결은 코드를 입력하면 주소를 다시 입력할 필요가 없다. Google 일정 수정은 Google Calendar에서 한다. 색상 메타데이터가 없는 iCal은 원래 Google 색상을 알아낼 수 없으며 기존 색상 선택/초기화 규칙을 따른다.

## 공통 문서·암호화 계약 v1

- `CalendarDocument = {version:1, entries:{[calendarId]:{[field]:{clock,writer,value}}}}`. 필드는 `source,url,name,present,visible,color`로 한정한다. `source`는 `ical|oauth`, `visible/present`는 boolean, `color`는 소문자 `#rrggbb|null`이다. 표시 중인 행에는 source/name/visible/color가 필요하다. iCal URL은 기존 HTTPS Google 비공개 iCal 허용 규칙을 그대로 통과해야 한다.
- iCal ID는 저장된 URL의 UTF-8 SHA-256 앞 12바이트를 소문자 hex로 표현한 `ical-<24hex>`다. 임의 URL 정규화로 기존 ID를 바꾸지 않는다. OAuth는 Google calendar ID를 유지한다. 네이티브에서 URL과 ID의 일치를 재검증한다.
- 변경 시 마지막 원자적 적용 baseline과 현재 로컬 설정을 대조해 바뀐 필드만 기록한다. clock은 전체 문서의 최대 clock 다음 정수, writer는 기기별 32자리 소문자 hex다. 높은 clock, 같은 clock의 높은 writer, 완전히 같은 stamp의 직렬화된 value 순으로 결정해 합치기 순서와 무관하게 수렴한다. 서로 다른 필드 수정은 함께 보존한다. `present:false` tombstone은 연결 해제를 전파하고 오래된 기기의 재등장을 막는다. 명시적 재연결은 새 stamp를 만든다.
- 연결코드는 무작위 32바이트를 패딩 없는 base64url로 인코딩한 `SLATE1-<43chars>`다. 암호화 키는 이 256비트를 그대로 AES-GCM 키로 사용한다. share ID는 같은 키의 SHA-256 앞 16바이트를 32자리 소문자 hex로 표현한다. 키는 서버로 보내지 않는다.
- 매 암호화 시 무작위 12바이트 IV와 128비트 인증 태그를 사용한다. UTF-8 JSON AAD는 정확히 `['Slate.CalendarSharing.v1', origin, ownerId, shareId, deviceId]`이며 origin은 설정된 정규화 Supabase origin이다. ciphertext에는 WebCrypto가 만든 태그가 포함된다. 서버 envelope는 `{version:1,iv:<base64url>,data:<base64url>}`뿐이다. 필드 순서가 다른 서버 JSON도 정상 receipt로 처리한다.
- canonical plaintext는 `version,entries` 순서, ID의 JavaScript 기본 정렬 순서, 필드는 `source,url,name,present,visible,color` 순서, stamp는 `clock,writer,value` 순서다. 문자열은 JSON escaping, UTF-8, 공백 없이 직렬화한다. Mac은 동일한 알고리즘의 fixture를 사용해 상호 검증한다.
- 한 share당 최대 32기기, 문서당 300개 ID, 활성 iCal 소스 100개, UTF-8 plaintext 최대 512,000바이트, ciphertext base64url 최대 700,000자다. 무한 누적/정리·키 교체·서버 기록 제거 기능은 이번 범위에 없다. 중지는 저장된 키를 폐기하거나 다른 기기의 접근을 취소하지 않는다.

표준: [Web Crypto AES-GCM](https://www.w3.org/TR/webcrypto/), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

## 서버와 로컬 적용

`public.slate_calendar_devices`의 기본키는 `(owner_id,share_id,device_id)`다. authenticated 사용자는 `auth.uid() = owner_id`인 행만 SELECT/INSERT/UPDATE할 수 있고 anon과 DELETE는 허용하지 않는다. 서버에는 암호문과 소유자·share·기기 식별자만 저장한다. REST는 같은 계정·share의 기기 문서를 조회하고, 각 문서의 소유자·기기·중복·AES-GCM 인증·형식을 확인한 뒤 합친다. 업로드는 자기 기기 행만 upsert하며 서버 receipt를 확인한다. 응답 유실 시 로컬 문서를 보관하고 다음 회차에 재시도한다.

Windows `google.sharing.private`는 기존 DPAPI 보안 저장 경로를 사용한다. binding(프로젝트/계정), 코드, device, 문서, baseline, bootstrap, 활성 여부, 최근 동기화 시각을 저장한다. 일반 WebView settings API는 `google.sharing.*`와 기존 비공개 iCal 경로를 차단한다. 전용 bridge는 실제 `sync.binding`과 대조한다. 네트워크 대기 중 로컬 설정이 바뀌면 fingerprint 비교로 적용을 거부하고 다음 회차에 재시도한다. 소스·표시·색상·문서·baseline은 하나의 SQLite transaction으로 저장한다. 연결 해제된 캐시도 로컬에 보존한다. 추가 소스는 등록만 하고 실제 일정 조회 시 다운로드한다.

공유 작업은 기존 동기화 큐로 직렬화한다. task sync 성공 여부와 별도로 공유를 시도하며 공유 오류는 `calendarSharingError`로 분리한다. 서버 테이블이 없거나 코드/인증/문서가 잘못되면 기존 로컬 연결을 보존한다. 실제 서버의 권한/네트워크/두 기기 실행 상태는 아래의 로컬 검사만으로 보장하지 않는다.

## Mac 후속 적용 계약

실제 설치본 0.9.37에 대응하는 소스와 Mac 빌드 환경을 확보한 뒤 적용한다. 저장소의 오래된 스냅샷이나 별도 통합 버전으로 교체하지 않는다. 기존 키체인 credential helper는 동결된 실행본·프로토콜을 그대로 보존한다. 새 `google.sharing.*` 키가 helper 허용 목록에 있다고 가정하지 않는다. 기존 허용된 암호화 `google.ical` envelope에 sources/preferences/sharing state를 함께 저장하는 등 실제 설치본과 호환되는 원자적 경로로 구현해야 한다. 일반 설정이나 파일에 비공개 URL·연결코드를 평문으로 저장하지 않는다.

전용 bridge의 `status/enable/pause/code/read/apply/synced`, binding 비교, fingerprint, 네이티브 URL/ID 검증, 기존 캐시·할일/outbox 보존을 이식한다. 공통 모델·암호화 fixture와 Windows↔Mac 양방향 설정 교환, 재시작, 연결 해제, 오프라인/응답 유실, 잘못된 코드와 계정, 키체인 접근 거부를 검증한다. Google 조회 전용·전체/업무/업무 외 표시·전체 새로고침·여러 소스·이름/색상 메뉴 계약도 함께 확인한다. 그 전에는 Mac에서 설정 이어쓰기가 된다고 안내하지 않는다.

## 검증 범위

2026-11-18: TypeScript 검사·Vite/Windows 빌드, 단위 검사 438개, 네이티브 기본 182개·Google 조회 60개·iCal 연결 24개·설정 공유 20개, 로컬 PostgreSQL 9개, 합성 UI 37개가 통과했다. 새 설정 카드의 밝은 테마 화면을 확인했으며 기존 Google 블록/전체 새로고침 검사는 밝은·어두운 테마를 함께 확인했다.

합성 프로필만 사용하는 단위 테스트는 수렴·독립 수정·연결 해제·재연결·초기 합치기, AES-GCM 변조·다른 프로젝트/계정/기기·잘못된 코드, 두 기기 REST 교환, 서버 부재·receipt 유실·할일 오류 분리를 검사한다. 네이티브 검사는 저장 암호화·binding·동시 수정·URL 식별자·원자적 rollback·캐시/토큰/outbox 보존·재시작을 확인한다. 브라우저 검사는 실제 네이티브 어댑터와 합성 REST/다른 기기 암호문을 조합한다. SQL 검사는 로컬 PostgreSQL에서 재적용, 자기 행 쓰기, 다른 계정/익명 접근 차단, envelope 제약과 삭제 불가를 확인한다. 실제 서버와 실제 Mac 실행본 검증은 미실행이다.
