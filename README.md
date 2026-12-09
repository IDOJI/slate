# Slate

Slate 전용 비공개 소스 저장소입니다. Windows와 Mac의 버전별 변경 사항, 소스 반영 범위와 설치 확인 기록은 [앱 개발 이력](docs/APP_DEVELOPMENT_HISTORY.md)에서 확인할 수 있습니다.

- Windows Sync v3 배포 소스는 [codex/windows-0.6.95](https://github.com/IDOJI/slate/tree/codex/windows-0.6.95)에서 관리합니다.
- 통합 소스의 Sync v4는 배포 전 준비 상태입니다. 빌드·설치 전 [서버 마이그레이션과 검증 조건](docs/SYNC.md)을 확인합니다.

이 문서는 기존 서버 연결 방법을 설명합니다. 소스 업로드는 설치된 앱·운영 서버·개인 데이터를 변경하지 않습니다.

- [Windows 소스·빌드 방법](windows/README.md)
- [Mac 빌드·호환성 안내](mac/README.md)
- [기능 목록](docs/FEATURES.md) · [구조와 데이터 계약](docs/ARCHITECTURE.md)
- [Release notes](docs/RELEASE_NOTES.md)
- [Supabase 서버 스키마](windows/supabase/schema.sql)

## 1. 무엇을 어디에 저장하나요?

| 대상 | 저장 위치 | 역할 |
| --- | --- | --- |
| 앱 소스·개발 문서 | 이 GitHub 저장소 | Windows·Mac에서 개발을 이어가기 |
| 기기의 할 일 데이터 | 각 기기의 SQLite | 인터넷 없이 저장하고 사용하기 |
| 기기 간 공유 데이터 | Supabase PostgreSQL | 카테고리·섹션·할 일·시간표·D-Day·루틴 관련 기록 동기화 |
| Slate 로그인 계정 | 해당 프로젝트의 Supabase Auth | 로그인 및 사용자별 데이터 접근 구분 |

로컬 변경을 먼저 저장하고, 로그인·인터넷 연결이 정상일 때 서버에 전송하며 다른 기기의 변경을 가져옵니다. 현재 Windows 구현은 실행 중 약 30초 간격으로 동기화를 시도합니다. 앱이 꺼져 있거나 기기가 잠든 동안 계속 전송되는 서비스는 아닙니다.

테마 등 기기별 설정과 세션의 실행 취소 이력은 공유 데이터와 별개입니다. GitHub에서 소스를 Pull해도 설치된 앱이 자동 업데이트되지는 않습니다. 새 소스를 빌드·설치해야 하며, 실제 할 일 데이터는 Supabase를 통해 동기화합니다.

## 2. 현재 사용하는 서버

현재 구성은 **Supabase의 관리형 클라우드 프로젝트**입니다.

| 항목 | 값 |
| --- | --- |
| 프로젝트 이름 | `slate` |
| 프로젝트 ID | `vattytbpkgbelivfuqgh` |
| 앱에 입력할 프로젝트 URL | `https://vattytbpkgbelivfuqgh.supabase.co` |
| 관리 화면 | [Supabase 프로젝트 대시보드](https://supabase.com/dashboard/project/vattytbpkgbelivfuqgh) |
| 소스 저장소 | [IDOJI/slate](https://github.com/IDOJI/slate) |

프로젝트 URL은 앱이 접근하는 API 주소입니다. 브라우저에서 할 일을 보는 웹사이트 주소는 아닙니다. 서버 운영은 Supabase가 담당하고, 프로젝트 소유자는 대시보드에서 데이터·인증·설정을 관리합니다.

이 주소는 기존에 설정한 프로젝트를 기록한 것입니다. 이 문서를 갱신하면서 운영 서버의 현재 데이터나 실시간 동기화 성공 여부를 확인한 것은 아닙니다.

## 3. 기존 Windows와 같은 데이터 연결하기

**맥용으로 새 프로젝트나 새 Slate 계정을 만들지 않습니다.** 같은 프로젝트와 기존 Slate 계정으로 연결해야 기존 데이터가 나타납니다.

준비할 것은 다음 네 가지입니다.

1. 이 저장소의 최신 소스
2. 위 프로젝트 URL
3. 해당 프로젝트의 공개 연결 키 `sb_publishable_…`
4. Windows Slate에서 사용 중인 이메일과 비밀번호

공개 키는 프로젝트 대시보드의 **Connect** 또는 **Settings → API Keys**에서 확인합니다. 공개 키는 프로젝트 연결에 사용하고, 데이터 접근 권한은 로그인과 서버의 사용자별 접근 규칙(RLS)으로 제한합니다. `sb_secret_…` 또는 `service_role` 관리자 키는 앱에 입력하지 않습니다. 실제 키 값과 로그인 비밀번호·세션 토큰은 이 저장소에 기록하지 않습니다. [공식 API 키 안내](https://supabase.com/docs/guides/getting-started/api-keys)

Windows 앱에서는 **설정 → 온라인 저장 · 기기 간 동기화**를 엽니다. 연결 전 화면에서 프로젝트 URL, 공개 키, 기존 Slate 계정의 이메일·비밀번호를 입력하고 **로그인**합니다. 이미 연결되어 있으면 **지금 동기화**를 누릅니다. 연결된 계정, 대기 중인 변경 수, 최근 동기화 시간, 오류 메시지를 확인합니다.

Supabase 대시보드에 로그인하는 관리자 계정과 Slate 앱의 로그인 계정은 서로 다른 용도입니다. 같은 이메일을 쓰더라도 자동으로 같은 계정이 되는 것은 아닙니다.

## 4. 서버를 처음 준비하거나 복구해야 하는 경우

이미 정상 동작 중인 기존 프로젝트를 다른 기기에서 연결하는 것만으로는 SQL을 다시 실행할 필요가 없습니다.

새 테스트 프로젝트를 만들거나 서버 스키마 오류를 해결해야 할 때에는 다음 절차를 따릅니다.

1. Supabase에서 대상 프로젝트를 확인합니다. 기존 데이터와 연동하려면 위의 기존 프로젝트를 사용하고, 개발 검증용이면 별도의 테스트 프로젝트를 사용합니다.
2. Authentication에서 이메일·비밀번호 가입/로그인을 사용할 수 있는지 확인합니다.
3. **SQL Editor → 새 쿼리**에서 [schema.sql](windows/supabase/schema.sql)의 전체 내용을 실행합니다. 운영 프로젝트를 변경하기 전에는 백업을 확보하고 SQL 내용을 검토합니다.
4. 이 SQL은 `categories`, `sections`, `tasks`, `slate_mutation_receipts`와 접근 규칙·저장 함수를 구성합니다. 기존 행을 유지하면서 이전 Slate 스키마를 갱신하도록 작성되어 있습니다. 앱이 자동 실행하는 SQL은 아닙니다.
5. SQL 실행 결과의 **Success. No rows returned**는 실행 성공을 뜻할 수 있습니다. 할 일 데이터가 없다는 뜻은 아닙니다. `select public.slate_schema_version();`의 결과가 설치용 Sync v3 기준 **3**인지 확인합니다. `main`의 Sync v4 소스를 설치하려면 [별도 마이그레이션 안내](docs/SYNC.md)에 따라 서버 버전 **4**를 먼저 검증합니다.
6. 앱에 해당 프로젝트 URL과 공개 키를 설정합니다. 새 테스트 프로젝트에서는 테스트 계정을 가입·인증하고, 기존 프로젝트에서는 기존 Slate 계정으로 로그인합니다.

현재 구현은 주기적으로 서버를 조회하므로 **Supabase Realtime을 별도로 활성화할 필요가 없습니다.** 사용자별 접근 규칙을 해제하지 않습니다. 클라이언트 쓰기는 `slate_apply_change` 함수를 통해 처리하고, 계정별 데이터 읽기는 RLS로 제한합니다.

### 이메일 확인 링크를 누르면 localhost 연결 오류가 나는 경우

인증 메일을 누른 뒤 `localhost:3000` 연결 오류가 뜬다면, 인증 후 이동 주소가 기본값으로 남아 있을 수 있습니다. 이메일 인증은 완료되었을 수도 있으므로 Slate로 돌아가 먼저 로그인해 봅니다. 실패하면 Authentication의 Users에서 이메일 확인 상태를 점검합니다.

배포 환경에서는 **Authentication → URL Configuration**에 실제로 운영하는 확인 완료 페이지의 Site URL과 필요한 Redirect URLs를 설정합니다. 존재하지 않는 주소나 처리 기능이 없는 앱 주소를 임의로 넣지 않습니다. Mac 전용 앱으로 인증 결과를 되돌리는 기능은 해당 앱의 콜백 처리와 함께 구현해야 합니다. 현재 Windows는 이메일 확인 후 앱에서 이메일·비밀번호로 로그인하는 흐름을 사용합니다. [공식 Redirect URL 안내](https://supabase.com/docs/guides/auth/redirect-urls)

## 5. 맥에서 빌드하고 연동하는 순서

1. GitHub Desktop에서 `https://github.com/IDOJI/slate.git`을 Clone합니다.
2. 저장소 루트를 Codex에서 열고 [Mac 개발 안내](mac/README.md)를 읽도록 합니다. `windows/`, `mac/`, `docs/`, `legacy/`는 저장소 루트에 있습니다.
3. 기존 Mac 네이티브 구현과 공유 React/TypeScript UI를 Mac 빌드 안내에 따라 빌드합니다. 설치용 Sync v3 소스와 `main`의 준비 중인 Sync v4 소스를 구분하고, 서명·Keychain·서버 버전 조건을 확인합니다.
4. 먼저 테스트 데이터로 검증합니다. 같은 프로젝트를 사용한다면 운영 계정과 구분되는 테스트 Slate 계정을 사용합니다.
5. 호환성을 확인한 Mac 앱에서 **같은 서버 URL·공개 키·기존 Slate 계정**으로 로그인하고 동기화합니다.
6. 각 기기는 독립된 로컬 데이터베이스를 생성합니다. Windows의 데이터베이스나 로그인 토큰 파일을 맥에 복사해 공용으로 사용하지 않습니다.

플랫폼 간 ID, 정렬 키, 날짜, 휴지통 상태, 루틴의 예약된 레코드 형식, 변경 대기열과 재시도 규칙을 보존합니다. Mac 소스와 Windows 소스를 통합했더라도 각 플랫폼의 빌드·설치·실제 기기 간 동기화 검증은 별도로 수행합니다.

## 6. 동기화 확인과 문제 해결

기존 Windows에서 **지금 동기화** 후 오류가 없고 대기 중인 변경이 0개인지, 최근 동기화 시간이 갱신되는지 확인합니다. Mac 구현 검증에는 별도의 테스트 계정으로 다음을 확인합니다.

- Windows에서 만든 항목이 Mac에 나타나는지
- Mac에서 바꾼 제목·날짜·시간표가 Windows에 반영되는지
- 완료/완료 해제, 휴지통/복원, 섹션 이동, 루틴 기록이 양쪽에서 일치하는지
- 오프라인 변경이 재연결 후 중복 없이 반영되는지

| 증상 | 확인할 것 |
| --- | --- |
| 로그인되지만 기존 목록이 없음 | 같은 프로젝트 URL과 같은 Slate 계정인지, 양쪽 동기화가 성공했는지 |
| 대기 중인 변경이 계속 남음 | 앱 오류 메시지, 인터넷 연결, 로그인 상태, Supabase 프로젝트 상태 |
| 시간표/D-Day/스키마 오류 | 이 저장소의 서버 SQL과 실제 서버 버전이 맞는지 |
| GitHub Pull 후 앱이 그대로임 | 해당 플랫폼의 앱을 새로 빌드·설치했는지 |
| Google Calendar 일정이 안 보임 | Google OAuth 연결은 별도 설정인지 확인 |

Google Calendar 연동은 선택 기능입니다. Google에 연결하지 않아도 Slate 자체 데이터의 Supabase 동기화는 사용할 수 있습니다.

## 7. 개발 변경 공유

작업 전 미커밋 변경을 확인하고 안전한 상태에서 Fetch/Pull로 최신 소스를 받습니다. 작업 후 필요한 검사와 문서 갱신을 마치고 **Slate 관련 변경만 Commit·Push**합니다. 다른 노트북에서 Pull한 뒤 해당 플랫폼 앱을 빌드합니다.

실행 파일, 실제 할 일 데이터베이스, 비밀번호, 인증 토큰, 개인 노트는 커밋하지 않습니다. 기존 작업을 덮어쓰거나 파일을 삭제하지 않습니다.
