# Slate v0.2 D-Day 스키마 업데이트

기존 Supabase 프로젝트의 SQL Editor에서 `schema.sql` **전체**를 실행합니다. 이 파일은 신규 설치와 v0.1 업그레이드에 공통으로 사용하며 여러 번 실행할 수 있습니다. 기존 할 일, 카테고리, 섹션, 사용자별 접근 정책, 변경사항 수신 확인 기록을 유지합니다. Slate 앱은 서버 DDL을 자동 실행하지 않습니다.

- `tasks.dday_enabled`: `boolean NOT NULL DEFAULT false`. 기존 항목은 D-Day 사용이 꺼진 상태가 됩니다.
- `slate_dday_requires_deadline`: D-Day를 켜려면 `deadline_date`가 있어야 합니다.
- `slate_apply_change`: D-Day를 저장하고 응답에도 실제 boolean 값을 반환합니다. 이전 클라이언트가 필드를 보내지 않으면 새 항목은 false, 기존 항목은 현재 값을 유지합니다. 이전 클라이언트가 활성 D-Day의 마감일만 지우는 요청은 거절됩니다.
- `slate_schema_version()`: 2를 반환합니다. v0.2 앱은 쓰기 전 이 함수를 확인하므로 전체 SQL을 배포하기 전에는 서버 쓰기를 시작하지 않고 로컬 대기열을 유지합니다.

컬럼 추가와 RPC 교체, 버전 함수 배포는 하나의 트랜잭션으로 실행됩니다. 컬럼만 따로 추가하지 마세요. `schema.sql` 실행 후 앱에서 동기화를 다시 시도합니다. 실제 프로젝트 연결, 계정 및 두 기기 간 동기화는 별도 현장 검증이 필요합니다.

Windows 로컬 SQLite는 첫 실행 시 `PRAGMA user_version` 1에서 2로 자동 변경됩니다. 변경 전에 SQLite Backup API로 `Slate-data/backups/slate-before-v1-to-v2-<UTC 시각>-<고유값>.db`를 만들며 기존 데이터와 대기열, 암호화 설정을 유지합니다. 기존 대기열 JSON에 D-Day 필드가 없으면 메모리에서는 false로 보완하되 서버 전송에서는 해당 필드를 생략하여 기존 mutation ID의 payload hash를 보존합니다. 더 최신 스키마의 데이터베이스는 현재 앱이 열지 않습니다.
