# Google Calendar 읽기 전용 연결

Slate 설정에는 Google 계정 연결 버튼만 표시한다. 연결하면 계정 이메일, 캘린더 선택, 연결 해제를 표시한다. Google 일정과 반복 일정은 선택한 날짜의 타임테이블 Google Calendar 열에 표시하며, Slate는 Google 일정을 생성·수정·삭제하지 않는다. 선택한 일정을 Slate 할 일로 가져오는 것은 로컬 할 일만 만든다.

## 앱 제작자 설정

1. Google Cloud에서 Calendar API를 활성화한다.
2. OAuth 동의 화면을 설정한다. External / Testing이라면 사용할 계정을 Test users에 등록한다.
3. OAuth 클라이언트를 **Desktop app** 유형으로 생성하고 JSON을 다운로드한다. Web application JSON은 사용하지 않는다.
4. JSON을 C:에 보관하고 Windows 빌드 시 `-GoogleOAuthConfig 'C:\경로\client.json'`을 전달한다. 기본값은 Windows 소스 폴더의 `google-oauth.desktop.json`이다. 기본 파일명은 Git에서 제외된다. OAuth JSON과 로그인 토큰을 저장소에 올리지 않는다.
5. 설정은 실행 파일 리소스로 포함된다. 파일이 없으면 기존 기기에 저장된 개발용 설정을 사용한다. 둘 다 없으면 로그인 버튼을 비활성화하고 준비되지 않았다는 안내를 표시한다. 임의의 Client ID나 가짜 연결을 만들지 않는다.

Google Cloud 프로젝트와 Desktop OAuth 클라이언트는 앱 제작자가 한 번 준비한다. 일반 사용자는 Google 계정에 로그인하고 접근 권한을 승인하기만 하면 된다. Desktop client secret은 서버 비밀키처럼 보호할 수 있는 값이 아니며, Google이 발급한 JSON에 포함되어 있으면 토큰 교환에 사용한다.

## 인증과 권한

- 기본 브라우저에서 로그인한다. 임시 IPv4 loopback listener와 매 요청마다 새 state / S256 PKCE를 사용한다.
- 요청 범위: `openid`, `email`, `calendar.calendarlist.readonly`, `calendar.events.readonly`.
- 로그인 후 Google userinfo에서 이메일을 가져와 계정 이름으로 표시한다.
- 토큰은 Windows CurrentUser DPAPI 저장소에 저장한다. 토큰과 Client Secret은 WebView 상태 응답에 반환하지 않는다.
- 이전 쓰기 권한 연결은 읽기 전용 연결로 다시 승인하도록 표시한다. 예전 토큰을 읽기 전용 연결이라고 표시하지 않는다. native bridge에서도 Calendar API의 GET 이외 요청과 `google.push`를 거절한다.
- 반복 일정은 `singleEvents=true`, `orderBy=startTime`과 해당 날짜의 로컬 자정부터 다음 자정까지의 범위로 조회한다.
- 연결 해제는 로컬 연결을 지우고 Google 권한 철회를 요청한다. 이미 가져온 Slate 할 일과 Google 일정은 유지한다.

External / Testing 상태에서 Calendar 권한을 사용하는 refresh token은 일반적으로 7일 뒤 만료되어 재연결이 필요하다. 실제 배포 시 Publishing status, 동의 화면 및 필요한 검증을 확인한다.

Mac 0.7.1은 Google Calendar native 인증을 아직 구현하지 않았다. 이 문서는 Windows 구현 및 Mac/iOS 포팅 계약이다. Mac은 Keychain과 Desktop OAuth, iOS는 Google의 iOS 로그인 방식과 해당 플랫폼 클라이언트를 구현해야 한다.

공식 근거: [Desktop OAuth / PKCE / loopback](https://developers.google.com/identity/protocols/oauth2/native-app), [Calendar 권한](https://developers.google.com/workspace/calendar/api/auth), [refresh token 만료 조건](https://developers.google.com/identity/protocols/oauth2#expiration).
