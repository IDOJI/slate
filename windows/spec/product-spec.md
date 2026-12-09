좋습니다. 지금부터는 단순한 아이디어가 아니라 **실제로 개발할 수 있는 제품 명세 + 구현 순서**로 잡겠습니다. 임시 프로젝트 이름은 `Slate`라고 하겠습니다. 🗂️

# 1. 최종 목표

Slate는 다음 성격의 앱입니다.

> **Things 3처럼 빠르고 단순하지만 Windows에서 키보드만으로 거의 모든 조작이 가능한 개인용 할 일 관리 앱**

기술 구조는 이렇게 확정하는 것을 추천합니다.

```text
Windows Desktop App
│
├─ Tauri 2
│
├─ React
│
├─ TypeScript
│
├─ SQLite        ← 실제 작업은 항상 여기서
│
└─ Sync Engine
       │
       ▼
   Supabase
   ├─ Login
   ├─ PostgreSQL
   └─ Realtime
```

가장 중요한 원칙은 **Local First**입니다.

```text
사용자 입력
   ↓
SQLite에 즉시 저장
   ↓
화면 즉시 변경
   ↓
서버 동기화는 뒤에서 처리
```

인터넷이 없어도 앱 자체는 완전히 사용할 수 있어야 합니다.

---

# 2. 기본 화면 구조

왼쪽에는 탐색 메뉴를 둡니다.

```text
┌─────────────────┬───────────────────────────────┐
│ Inbox           │ 박사과정                     │
│ Today           │                               │
│ Upcoming        │ 논문                          │
│ Calendar        │ ○ 논문 1 읽기           D-3 │
│                 │ ○ 논문 정리                   │
│ ─────────────── │                               │
│ Categories      │ 통계 공부                     │
│                 │ ○ Bayesian 공부              │
│ 박사과정        │ ○ Survival Analysis           │
│ 개인            │                               │
│ 쇼핑            │                               │
│                 │                               │
│ + Category      │                               │
└─────────────────┴───────────────────────────────┘
```

**계층 구조**는:

```text
Category
   ↓
Section
   ↓
Task
```

입니다.

단, Section 없이 Category에 바로 Task를 넣는 것도 허용합니다.

---

# 3. Task 구조

할 일 하나에는 처음부터 다음 정보를 갖게 합니다.

```ts
type Task = {
  id: string;

  categoryId: string;
  sectionId: string | null;

  title: string;
  notes: string;

  sortKey: string;

  scheduledDate: string | null;
  deadlineDate: string | null;

  completedAt: string | null;

  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};
```

여기서 중요한 것이 `scheduledDate`와 `deadlineDate`를 따로 두는 것입니다.

### 📅 scheduledDate

> 이 일을 **언제 할 것인가**

예:

```text
논문 읽기

예정
9월 15일
```

### 🚨 deadlineDate

> 이 일을 **언제까지 끝내야 하는가**

```text
IRB 제출

Deadline
9월 20일

D-9
```

둘 다 설정할 수도 있습니다.

---

# 4. 키보드 UX를 가장 먼저 구현

Slate의 가장 중요한 부분입니다.

| 단축키                | 동작          |
| ------------------ | ----------- |
| `Ctrl + N`         | 새 Task      |
| `Ctrl + Shift + N` | 새 Section   |
| `Ctrl + ↑`         | Task 위로 이동  |
| `Ctrl + ↓`         | Task 아래로 이동 |
| `Enter`            | Task 열기/수정  |
| `Space`            | 완료 / 완료 취소  |
| `Delete`           | 삭제          |
| `Esc`              | 현재 입력 취소    |
| `Ctrl + F`         | 검색          |

## `Ctrl + N`

현재 상황을 이용하도록 만듭니다.

예를 들어:

```text
논문
○ 논문 A
○ 논문 B   ← 선택
○ 논문 C
```

여기서 `Ctrl+N`:

```text
논문
○ 논문 A
○ 논문 B
○ █        ← 새 Task
○ 논문 C
```

즉 **선택된 Task 바로 아래에 생성**합니다.

Task가 선택되어 있지 않으면 현재 Category 맨 위에 생성합니다.

Section이 선택되어 있으면 해당 Section 안에 생성합니다.

---

# 5. `Ctrl + ↑ / ↓`

이것은 Slate의 핵심 기능으로 따로 구현합니다.

예:

```text
논문

○ A
○ B       ← 선택
○ C
```

`Ctrl + ↓`

```text
○ A
○ C
○ B       ← 선택
```

또한 Section 경계를 넘어갈 수 있습니다.

```text
논문

Section A
○ A
○ B       ← 선택

Section B
○ C
○ D
```

`Ctrl + ↓`

```text
Section A
○ A

Section B
○ B       ← 이동
○ C
○ D
```

반대로 `Ctrl + ↑`도 동일합니다.

---

# 6. 순서 저장 방식

처음 이야기했던 단순한

```text
position = 1
position = 2
position = 3
```

보다 조금 더 좋은 방법을 쓰겠습니다.

```text
sortKey
```

를 사용합니다.

예:

```text
Task A    a
Task B    m
Task C    z
```

A와 B 사이에 새 Task가 들어가면:

```text
Task A    a
New       g
Task B    m
Task C    z
```

처럼 **중간 값**을 생성합니다.

이것을 흔히 **fractional indexing**이라고 합니다.

이 방법을 선택하는 이유는 서버 동기화 때문입니다.

단순 정수 position을 사용하면 하나를 이동할 때:

```text
1
2
3
4
5
```

여러 Task를 한꺼번에 UPDATE해야 합니다.

`sortKey`를 사용하면 대부분 **이동한 Task 하나만 수정하면 됩니다.**

---

# 7. SQLite 설계

MVP에는 5개 테이블 정도면 충분합니다.

```text
categories
sections
tasks

sync_outbox
sync_state
```

### categories

```text
id
name
sort_key

created_at
updated_at
deleted_at
```

### sections

```text
id
category_id

name
sort_key

created_at
updated_at
deleted_at
```

### tasks

```text
id

category_id
section_id

title
notes

sort_key

scheduled_date
deadline_date

completed_at

created_at
updated_at
deleted_at
```

---

# 8. 삭제는 실제 삭제를 하지 않음

동기화 때문에 중요합니다.

Task를 삭제했을 때:

```sql
DELETE FROM tasks ...
```

하지 않습니다.

대신:

```text
deleted_at = 2026-09-11T10:30:00
```

처럼 표시합니다.

화면에서는 안 보여주지만 DB에는 잠시 남아 있습니다.

이걸 **soft delete** 또는 **tombstone**이라고 합니다.

그래야 다른 PC에도

```text
"이 Task는 삭제됐다."
```

라고 전달할 수 있습니다.

---

# 9. D-Day

deadline이 있을 때만 표시합니다.

```text
deadline = 오늘 + 10일

→ D-10
```

```text
deadline = 내일

→ D-1
```

```text
deadline = 오늘

→ D-Day
```

```text
deadline = 어제

→ D+1
```

완료된 Task에서는 기본적으로 D-Day를 숨깁니다.

---

# 10. Today 화면

Today에는 다음 Task를 보여줍니다.

```text
scheduled_date = 오늘

+

scheduled_date가 지났지만
완료되지 않은 Task
```

예:

```text
Today

Overdue
○ 논문 정리

Today
○ 교수님 이메일
○ Bayesian 공부          D-2
```

---

# 11. Upcoming

예정된 할 일을 날짜별로 보여줍니다.

```text
Upcoming

9월 12일
○ 논문 읽기

9월 13일
○ 통계 공부

9월 15일
○ 발표자료 만들기       D-2
```

처음에는 복잡한 UI가 필요 없습니다.

---

# 12. Calendar 📅

첫 버전은 월간 캘린더만 만듭니다.

```text
          September 2026

Mon Tue Wed Thu Fri Sat Sun

     1   2   3   4   5   6

 7   8   9  10  11  12  13
                 ●   ●

14  15  16  17  18  19  20
    ●               🚨
```

표시는:

```text
● scheduled
🚨 deadline
```

날짜를 선택하면 오른쪽에:

```text
September 15

Scheduled
○ 논문 읽기
○ Survival 공부

Deadline
○ IRB 제출
```

처럼 보여줍니다.

### 나중에 추가

```text
Task Drag
    ↓
Calendar 날짜
    ↓
scheduled_date 변경
```

은 v0.2로 미룹니다.

---

# 13. Task 상세 화면

Task를 클릭하거나 `Enter`를 누르면 작은 패널을 띄웁니다.

```text
┌────────────────────────────────┐
│ 논문 읽기                       │
│                                │
│ Notes                          │
│ 논문의 Methods 부분 정리       │
│                                │
│ 📅 Scheduled     Sep 15        │
│ 🚨 Deadline      Sep 20        │
│                                │
│ Category         박사과정      │
│ Section          논문          │
└────────────────────────────────┘
```

모달보다는 **오른쪽 side panel**이 좋습니다.

메인 목록을 가리지 않기 때문입니다.

---

# 14. 서버 동기화

여기서 Supabase가 등장합니다.

하지만 앱 실행 자체는 Supabase에 의존하지 않습니다.

```text
React
 │
 ▼
SQLite
 │
 ├───────────────┐
 │               │
 ▼               ▼
화면 표시      sync_outbox
                  │
                  ▼
              Supabase
```

---

# 15. Sync Outbox

사용자가 Task를 만들면 SQLite에 Task를 저장하면서 동시에:

```text
sync_outbox
```

에도 기록합니다.

예:

```json
{
  "entity": "task",
  "entity_id": "abc123",
  "operation": "upsert"
}
```

인터넷이 연결되면:

```text
sync_outbox
       ↓
Supabase 업로드
       ↓
성공
       ↓
outbox에서 삭제
```

실패하면 그대로 둡니다.

다음 동기화 때 다시 시도합니다.

---

# 16. Supabase DB

서버는 거의 SQLite와 동일하게 만듭니다.

추가되는 중요한 필드는:

```text
owner_id
```

입니다.

```text
tasks

id
owner_id

category_id
section_id

title
notes

sort_key

scheduled_date
deadline_date

completed_at

created_at
updated_at
deleted_at
```

---

# 17. 로그인

첫 버전에서는 복잡하게 만들 필요 없습니다.

```text
Email
Password
```

만 지원합니다.

로그인하면:

```text
Supabase Auth
       ↓
user UUID
       ↓
owner_id
```

가 됩니다.

나중에:

```text
Google Login
Apple Login
Magic Link
```

을 추가할 수 있습니다.

---

# 18. 보안

데스크톱 앱 안에는 **Supabase service role key를 절대 넣으면 안 됩니다.**

앱에는 공개용 키만 두고 Supabase RLS를 적용합니다.

규칙은 아주 단순합니다.

```text
현재 로그인한 user ID

=

row.owner_id
```

일 때만 데이터 접근 허용.

즉:

```text
ido

→ ido Task 읽기 ✅
→ ido Task 수정 ✅

다른 사람 Task 읽기 ❌
```

가 됩니다.

---

# 19. 두 PC에서 동기화

예를 들어:

```text
Windows PC A

Ctrl + N
"논문 읽기"
```

하면:

```text
SQLite A
   ↓
Supabase
   ↓
Windows PC B
   ↓
SQLite B
```

가 됩니다.

PC B에서 앱을 켜두고 있다면 Supabase Realtime은:

```text
"서버에 변경사항 있음"
```

이라는 신호만 보냅니다.

그러면 PC B가 서버와 sync합니다.

---

# 20. 충돌 처리

개인 앱이라도 이건 처음부터 정해야 합니다.

예를 들어 인터넷이 끊긴 상태에서:

```text
PC A
논문 읽기 → 논문 1 읽기

PC B
논문 읽기 → 논문 정독
```

두 PC가 나중에 연결될 수 있습니다.

MVP에서는 복잡한 Git 같은 병합을 하지 않고:

> **같은 Task를 수정한 경우 마지막 서버 업데이트를 적용**

하는 `Last Write Wins` 방식으로 시작하겠습니다.

개인용 Task 앱에서는 충분히 현실적인 방법입니다.

추후 필요하면 conflict history를 붙일 수 있습니다.

---

# 21. 코드 구조

프로젝트를 기능별로 나누는 것을 추천합니다.

```text
src/
│
├── app/
│   ├── App.tsx
│   └── routes.ts
│
├── components/
│   ├── Sidebar.tsx
│   ├── TaskList.tsx
│   ├── TaskItem.tsx
│   └── SectionHeader.tsx
│
├── features/
│   │
│   ├── tasks/
│   │   ├── createTask.ts
│   │   ├── updateTask.ts
│   │   ├── moveTask.ts
│   │   └── deleteTask.ts
│   │
│   ├── categories/
│   ├── sections/
│   ├── calendar/
│   └── sync/
│       ├── push.ts
│       ├── pull.ts
│       └── sync.ts
│
├── db/
│   ├── database.ts
│   ├── migrations.ts
│   └── repositories/
│
├── lib/
│   ├── supabase.ts
│   ├── dates.ts
│   ├── sortKey.ts
│   └── shortcuts.ts
│
├── stores/
│   └── uiStore.ts
│
└── types/
    ├── task.ts
    ├── category.ts
    └── section.ts
```

중요한 원칙은 UI 코드에서 직접 SQL을 실행하지 않는 것입니다.

❌ 이렇게 하지 않고:

```text
TaskItem
   ↓
SQLite
```

✅ 이렇게 합니다.

```text
TaskItem
   ↓
moveTask()
   ↓
TaskRepository
   ↓
SQLite
```

나중에 동기화 코드를 추가하기 훨씬 쉬워집니다.

---

# 22. 실제 개발 단계

이 순서가 가장 중요합니다.

| 단계      | 구현                    | 완료 기준                         |
| ------- | --------------------- | ----------------------------- |
| **M0**  | 프로젝트 뼈대               | Windows에서 앱 실행                |
| **M1**  | SQLite                | 종료/재실행해도 데이터 유지               |
| **M2**  | Category/Section/Task | 기본 CRUD 가능                    |
| **M3**  | 키보드 UX                | Ctrl+N, Shift+Ctrl+N, Ctrl+↑↓ |
| **M4**  | Task 상세               | notes/date/deadline 수정        |
| **M5**  | 날짜 화면                 | Today, Upcoming, D-Day        |
| **M6**  | Calendar              | 월간 Calendar                   |
| **M7**  | Supabase Auth         | 로그인 가능                        |
| **M8**  | Sync                  | 한 PC → 서버                     |
| **M9**  | Multi-device          | PC A ↔ PC B                   |
| **M10** | 안정화                   | 충돌/오프라인/에러 처리                 |

---

# 23. 특히 M1~M3를 먼저 완성

첫 번째 실질적인 목표는 이것입니다.

```text
앱 실행

↓

Category 생성

↓

Ctrl + Shift + N
"논문"

↓

Ctrl + N
"논문 읽기"

↓

Ctrl + N
"논문 정리"

↓

Ctrl + ↑
Ctrl + ↓

↓

Space
완료

↓

앱 종료

↓

다시 실행

↓

모든 데이터 그대로
```

여기까지 되면 **이미 기본적으로 사용할 수 있는 Task Manager**입니다.

서버는 아직 없어도 됩니다.

---

# 24. 두 번째 목표

그다음:

```text
Task
 ↓
Scheduled Date
Deadline
 ↓
Today
Upcoming
D-Day
Calendar
```

를 붙입니다.

이 시점이면 기능 면에서도 상당히 완성된 앱입니다.

---

# 25. 마지막에 서버

그 후에:

```text
Supabase 회원가입

↓

로그인

↓

SQLite → Supabase

↓

Supabase → SQLite

↓

Realtime

↓

PC A ↔ PC B
```

를 붙입니다.

**서버 동기화를 마지막에 하는 이유**는 동기화 버그와 기본 앱 버그를 분리할 수 있기 때문입니다.

---

# 26. v0.1에서 일부러 빼야 하는 기능

처음부터 넣지 않는 것이 좋습니다.

* 반복 Task
* 태그
* 파일 첨부
* 공유 프로젝트
* 팀 기능
* Google Calendar 연동
* 자연어 날짜 입력
* 모바일 앱
* 알림
* Widget
* AI 기능

이것들은 **기본 앱이 안정된 이후** 추가합니다.

---

# 27. v0.1 완성 기준 ✅

아래 시나리오가 전부 되면 v0.1을 완성으로 봅니다.

```text
✅ Category 생성
✅ Section 생성

✅ Ctrl + N
✅ Ctrl + Shift + N

✅ Task 위/아래 이동
✅ Section 사이 이동

✅ Task 완료
✅ Task 삭제
✅ Notes

✅ Scheduled Date
✅ Deadline
✅ D-Day

✅ Today
✅ Upcoming
✅ Calendar

✅ 앱 재실행 후 데이터 유지

✅ 인터넷 없이 사용 가능

✅ Supabase 로그인

✅ PC A에서 만든 Task가 PC B에 나타남

✅ PC B에서 수정하면 PC A에도 반영됨

✅ 인터넷이 끊겨도 Task 생성 가능

✅ 인터넷이 돌아오면 자동 동기화
```

## 제가 생각하는 **바로 다음 구현 순서**

이제 설계는 충분합니다. 실제 코딩에 들어간다면 **서버부터 만들지 않고**, 다음 네 가지부터 구현하는 것이 가장 좋습니다.

```text
1. Tauri + React 앱 생성
        ↓
2. SQLite DB와 migration 작성
        ↓
3. Sidebar + Category + Section + Task UI
        ↓
4. Ctrl+N / Ctrl+Shift+N / Ctrl+↑↓ 구현
```

특히 **4번까지 완성한 후 한 번 앱을 직접 써보는 것**이 중요합니다. Things 3에서 좋아했던 느낌이 실제로 살아있는지 확인한 후 Calendar와 Supabase를 붙이는 편이 구조를 다시 뜯어고칠 가능성을 크게 줄입니다. 🛠️
