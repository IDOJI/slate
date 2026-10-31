import assert from 'node:assert/strict';
import test from 'node:test';
import { SyncEngine, toServerRow, fromServerRow, type Bridge } from '../src/sync';
import type { Category, Task } from '../src/types';

const owner = '11111111-1111-4111-8111-111111111111';
const otherOwner = '22222222-2222-4222-8222-222222222222';
const config = { url: 'https://slate-test.supabase.co', publishableKey: 'sb_publishable_test' };
const time = '2026-09-11T00:00:00.000Z';
const category: Category = { id: 'inbox', name: 'Inbox', sortKey: 'a0', createdAt: time, updatedAt: time, deletedAt: null };
const task: Task = {
  id: 'task-a', categoryId: 'inbox', sectionId: null, title: '한글 작업', notes: '보존할 메모',
  sortKey: 'a1', scheduledDate: '2026-09-11', deadlineDate: '2026-09-15',
  scheduledStartMinute: null, scheduledEndMinute: null,
  ddayEnabled: true,
  completedAt: null, createdAt: time, updatedAt: time, deletedAt: null,
};
const session = (userId = owner, expiresAt = Math.floor(Date.now() / 1000) + 3600) => ({
  access_token: `access-${userId}`, refresh_token: 'refresh-token', expires_at: expiresAt,
  user: { id: userId, email: 'test@example.com' },
});
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

test('two devices exchange task notes/checklist, time, completion and tombstones; offline edits retry', async () => {
  const rows = new Map<string, Map<string, Record<string, unknown>>>();
  const receipts = new Map<string, unknown>();
  let online = true;
  const server = (request: RequestRecord) => {
    if (!online) throw new TypeError('test server offline');
    assert.equal((request.init.headers as Record<string, string>).Authorization, `Bearer access-${owner}`);
    if (request.url.pathname.endsWith('slate_apply_change')) {
      const { p_entity, p_mutation_id, p_value } = JSON.parse(String(request.init.body));
      if (receipts.has(p_mutation_id)) return response({ applied: false, duplicate: true });
      const table = rows.get(p_entity) ?? new Map<string, Record<string, unknown>>();
      rows.set(p_entity, table);
      table.set(p_value.id, { ...p_value, owner_id: owner });
      const receipt = { applied: true, row: p_value };
      receipts.set(p_mutation_id, receipt);
      return response(receipt);
    }
    const entity = request.url.pathname.split('/').at(-1)!;
    assert.equal(request.url.searchParams.get('owner_id'), `eq.${owner}`);
    const after = request.url.searchParams.get('id')?.slice(3) ?? '';
    return response([...rows.get(entity)?.values() ?? []].filter(row => String(row.id) > after).sort((a,b) => String(a.id).localeCompare(String(b.id))));
  };
  const windows = fixture({ fetch: server }), mac = fixture({ fetch: server });
  windows.settings.set('sync.installation', JSON.stringify('windows-test'));
  mac.settings.set('sync.installation', JSON.stringify('mac-test'));
  const notes = 'memo\n\n<!-- slate-subtasks:v1 -->\n[{"id":"step1","title":"check","completed":false}]';
  const original = { ...task, notes, scheduledStartMinute: 540, scheduledEndMinute: 600 };
  windows.state.pending = [
    { id: 1, entity: 'categories', entityId: category.id, payload: category },
    { id: 2, entity: 'tasks', entityId: task.id, payload: original },
  ];
  await windows.engine.syncOnce();
  await mac.engine.syncOnce();
  const latest = (device: ReturnType<typeof fixture>) => (device.state.merges.filter((change: any) => change.entity === 'tasks').at(-1) as { value: Task }).value;
  assert.deepEqual(latest(mac), original);
  const completed = { ...original, completedAt: time, updatedAt: '2026-09-12T00:00:00.000Z' };
  mac.state.pending = [{ id: 1, entity: 'tasks', entityId: task.id, payload: completed }];
  online = false;
  await assert.rejects(mac.engine.syncOnce(), /offline/);
  assert.equal(mac.state.pending.length, 1);
  online = true;
  await mac.engine.syncOnce();
  await windows.engine.syncOnce();
  assert.deepEqual(latest(windows), completed);
  const deleted = { ...completed, deletedAt: time, updatedAt: '2026-09-13T00:00:00.000Z' };
  windows.state.pending = [{ id: 3, entity: 'tasks', entityId: task.id, payload: deleted }];
  await windows.engine.syncOnce();
  await mac.engine.syncOnce();
  assert.deepEqual(latest(mac), deleted);
  assert.equal((await mac.engine.getStatus()).pendingCount, 0);
  assert.ok((await mac.engine.getStatus()).lastSyncedAt);
});
type Pending = { id: number; entity: 'categories' | 'tasks'; entityId: string; payload: Category | Task; legacyDdayMissing?: boolean; legacyScheduleTimeMissing?: boolean };
type RequestRecord = { url: URL; init: RequestInit };

function fixture(options: { signedIn?: boolean; schemaVersion?: number; hostProtocol?:number; fetch?: (request: RequestRecord) => Response | Promise<Response>; beforeCall?: (method: string, args: unknown) => void } = {}) {
  const settings = new Map<string, string>([
    ['sync.config', JSON.stringify(config)], ['sync.installation', JSON.stringify('test-installation')],
  ]);
  if (options.signedIn !== false) {
    settings.set('sync.session', JSON.stringify(session()));
    settings.set('sync.binding', JSON.stringify({ url: config.url, userId: owner }));
  }
  const state = { pending: [] as Pending[], acked: [] as number[], merges: [] as unknown[], requests: [] as RequestRecord[], calls: [] as { method: string; key?: string }[] };
  const call: Bridge = async <T>(method: string, args?: unknown): Promise<T> => {
    const data = args as { key: string; value: string | null; ids: number[]; changes: unknown[] };
    state.calls.push({ method, key: data?.key });
    options.beforeCall?.(method, args);
    let result: unknown;
    switch (method) {
      case 'settings.get': result = settings.get(data.key) ?? null; break;
      case 'settings.set': if (data.value === null) settings.delete(data.key); else settings.set(data.key, data.value); break;
      case 'settings.retrySecureAccess': result = true; break;
      case 'metadata': result = { pendingCount: state.pending.length,syncProtocol:options.hostProtocol }; break;
      case 'sync.cache.get': result=settings.get(`cache:${data.key}`)??null;break;
      case 'sync.cache.set': settings.set(`cache:${data.key}`,data.value!);break;
      case 'sync.pending': result = structuredClone(state.pending); break;
      case 'sync.ack': state.acked.push(...data.ids); state.pending = state.pending.filter(item => !data.ids.includes(item.id)); break;
      case 'sync.merge': state.merges.push(...data.changes); break;
      default: throw new Error(`Unexpected bridge call ${method}`);
    }
    return result as T;
  };
  const fetcher: typeof fetch = async (input, init = {}) => {
    const request = { url: new URL(String(input)), init };
    state.requests.push(request);
    if (request.url.pathname === '/rest/v1/rpc/slate_schema_version') return response(options.schemaVersion ?? 3);
    if (options.fetch) return options.fetch(request);
    if (request.url.pathname === '/auth/v1/token') return response(session());
    if (request.url.pathname === '/rest/v1/rpc/slate_apply_change') {
      const sent = JSON.parse(String(init.body)).p_value;
      return response({ applied: true, row: { dday_enabled: false, scheduled_start_minute: null, scheduled_end_minute: null, ...sent } });
    }
    return response([]);
  };
  return { engine: new SyncEngine(call, fetcher), state, settings };
}

test('server mapping preserves notes, date-only fields and tombstones, and excludes owner input', () => {
  const mapped = toServerRow('tasks', { ...task, deletedAt: time, owner_id: otherOwner } as Task);
  assert.equal(mapped.notes, task.notes);
  assert.equal(mapped.scheduled_date, task.scheduledDate);
  assert.equal(mapped.dday_enabled, true);
  assert.equal(mapped.deleted_at, time);
  assert.equal(mapped.owner_id, undefined);
  assert.equal(mapped.categoryId, undefined);
});

test('rejects a secret key, legacy service-role key, insecure URL and project change', async () => {
  const { engine } = fixture();
  await assert.rejects(engine.configure({ ...config, publishableKey: 'sb_secret_do-not-use' }), /Secret/);
  const unsafeJwt = `e30.${btoa(JSON.stringify({ role: 'service_role' }))}.signature`;
  await assert.rejects(engine.configure({ ...config, publishableKey: unsafeJwt }), /공개 키/);
  await assert.rejects(engine.configure({ ...config, url: 'http://slate-test.supabase.co' }), /HTTPS/);
  await assert.rejects(engine.configure({ ...config, url: 'https://different.supabase.co' }), /기존 Supabase 프로젝트/);
});

test('first login binds local database; sign-out preserves ownership and a different account cannot sync', async () => {
  let currentUser = owner;
  const { engine, settings, state } = fixture({ signedIn: false, fetch: request =>
    request.url.pathname === '/auth/v1/token' ? response(session(currentUser)) : response({}),
  });
  await engine.signIn('test@example.com', 'test-only-password');
  assert.equal(JSON.parse(settings.get('sync.binding')!).userId, owner);
  await engine.signOut();
  assert.equal(settings.has('sync.session'), false);
  assert.equal(JSON.parse(settings.get('sync.binding')!).userId, owner);
  currentUser = otherOwner;
  await assert.rejects(engine.signIn('other@example.com', 'test-only-password'), /다른 계정/);
  assert.equal((await engine.getStatus()).authenticated, false);
  assert.equal(state.requests.filter(item => item.url.pathname.startsWith('/rest/')).length, 0);
});

test('email-confirmation signup does not create a session or bind a database', async () => {
  const { engine, settings } = fixture({ signedIn: false, fetch: () => response({ user: { id: owner } }) });
  const result = await engine.signUp('test@example.com', 'test-only-password');
  assert.equal(result.needsEmailConfirmation, true);
  assert.equal(result.status.authenticated, false);
  assert.equal(settings.has('sync.binding'), false);
});

test('pushes parents first, coalesces updates, and acknowledges only captured IDs', async () => {
  const { engine, state } = fixture({ fetch: request => {
    if (request.url.pathname.endsWith('slate_apply_change')) {
      const payload = JSON.parse(String(request.init.body));
      if (payload.p_entity === 'tasks') state.pending.push({ id: 4, entity: 'tasks', entityId: task.id, payload: { ...task, title: '동기화 중 새 편집' } });
      return response({ applied: true, row: payload.p_value });
    }
    return response([]);
  } });
  state.pending = [
    { id: 1, entity: 'tasks', entityId: task.id, payload: task },
    { id: 2, entity: 'categories', entityId: category.id, payload: category },
    { id: 3, entity: 'tasks', entityId: task.id, payload: { ...task, title: '최신 편집' } },
  ];
  const status = await engine.syncOnce();
  const pushes = state.requests.filter(item => item.url.pathname.endsWith('slate_apply_change')).map(item => JSON.parse(String(item.init.body)));
  assert.deepEqual(pushes.map(item => item.p_entity), ['categories', 'tasks']);
  assert.equal(pushes[1].p_value.title, '최신 편집');
  assert.equal(pushes[1].p_mutation_id, 'test-installation:3');
  assert.deepEqual(state.acked, [2, 1, 3]);
  assert.deepEqual(state.pending.map(item => item.id), [4]);
  assert.equal(status.pendingCount, 1);
  assert.equal(status.busy, false);
});

test('a lost HTTP response retains outbox and retry uses the exact same mutation ID', async () => {
  let firstAttempt = true;
  const { engine, state } = fixture({ fetch: request => {
    if (request.url.pathname.endsWith('slate_apply_change')) {
      if (firstAttempt) { firstAttempt = false; throw new TypeError('Network unavailable after commit'); }
      return response({ applied: false, duplicate: true });
    }
    return response([]);
  } });
  state.pending = [{ id: 7, entity: 'tasks', entityId: task.id, payload: task }];
  await assert.rejects(engine.syncOnce(), /Network unavailable/);
  assert.equal(state.pending.length, 1);
  assert.equal(state.acked.length, 0);
  await engine.syncOnce();
  const pushes = state.requests.filter(item => item.url.pathname.endsWith('slate_apply_change'));
  assert.equal(pushes.length, 2);
  assert.equal(pushes[0].init.body, pushes[1].init.body);
  assert.equal(state.pending.length, 0);
});

test('does not acknowledge a successful HTTP response without a valid mutation receipt', async () => {
  const { engine, state } = fixture({ fetch: request => response(request.url.pathname.endsWith("slate_apply_change") ? {} : []) });
  state.pending = [{ id: 1, entity: 'tasks', entityId: task.id, payload: task }];
  await assert.rejects(engine.syncOnce(), /저장 확인/);
  assert.equal(state.acked.length, 0);
});

test('pull uses keyset pagination even for short pages and includes deleted tasks', async () => {
  const { engine, state } = fixture({ fetch: request => {
    if (request.url.pathname.endsWith('/categories')) {
      return request.url.searchParams.has('id') ? response([]) : response([{ ...toServerRow('categories', category), owner_id: owner }]);
    }
    if (request.url.pathname.endsWith('/tasks')) {
      const cursor = request.url.searchParams.get('id');
      if (!cursor) return response([{ ...toServerRow('tasks', task), owner_id: owner }]);
      if (cursor === 'gt.task-a') return response([{ ...toServerRow('tasks', { ...task, id: 'task-b', deletedAt: time }), owner_id: owner }]);
    }
    return response([]);
  } });
  await engine.syncOnce();
  const taskPages = state.requests.filter(item => item.url.pathname.endsWith('/tasks') && item.url.searchParams.get('select') === '*');
  assert.deepEqual(taskPages.map(item => item.url.searchParams.get('id')), [null, 'gt.task-a', 'gt.task-b']);
  assert.equal(taskPages[0].url.searchParams.get('owner_id'), `eq.${owner}`);
  assert.equal((state.merges.at(-1) as { value: Task }).value.deletedAt, time);
  assert.equal((state.merges.at(-1) as { value: Record<string, unknown> }).value.owner_id, undefined);
});

test('rejects cross-account pull data before calling local merge', async () => {
  const { engine, state } = fixture({ fetch: () => response([{ ...toServerRow('categories', category), owner_id: otherOwner }]) });
  await assert.rejects(engine.syncOnce(), /다른 계정/);
  assert.equal(state.merges.length, 0);
});

test('refreshes expired session before REST requests and stores the rotated token', async () => {
  const { engine, state, settings } = fixture({ fetch: request => {
    if (request.url.pathname === '/auth/v1/token') return response({ ...session(), access_token: 'rotated-access', refresh_token: 'rotated-refresh' });
    return response([]);
  } });
  settings.set('sync.session', JSON.stringify(session(owner, 1)));
  await engine.syncOnce();
  assert.equal(state.requests[0].url.searchParams.get('grant_type'), 'refresh_token');
  assert.equal((state.requests[1].init.headers as Record<string, string>).Authorization, 'Bearer rotated-access');
  assert.equal((state.requests[0].init.headers as Record<string, string>).Authorization, undefined);
  assert.equal(JSON.parse(settings.get('sync.session')!).refresh_token, 'rotated-refresh');
});

test('overlapping sync triggers share one in-flight run', async () => {
  const { engine, state } = fixture();
  const first = engine.syncOnce();
  const second = engine.syncOnce();
  assert.equal(first, second);
  await Promise.all([first, second]);
  assert.equal(state.requests.length, 4);
});

test('D-Day mapping preserves booleans and gives old records a false default', () => {
  assert.equal((fromServerRow('tasks', toServerRow('tasks', task)).value as Task).ddayEnabled, true);
  const oldServer = toServerRow('tasks', task, true);
  assert.equal(Object.hasOwn(oldServer, 'dday_enabled'), false);
  assert.equal((fromServerRow('tasks', oldServer).value as Task).ddayEnabled, false);
  const { ddayEnabled: _omitted, ...legacy } = task;
  assert.equal(toServerRow('tasks', legacy as Task).dday_enabled, false);
  assert.throws(() => fromServerRow('tasks', { ...toServerRow('tasks', task), dday_enabled: 1 }), /D-Day/);
});

test('legacy outbox retry preserves its original wire payload and mutation ID', async () => {
  const { engine, state } = fixture();
  state.pending = [{ id: 18, entity: 'tasks', entityId: task.id, payload: { ...task, ddayEnabled: false }, legacyDdayMissing: true }];
  await engine.syncOnce();
  const push = state.requests.find(item => item.url.pathname.endsWith('slate_apply_change'))!;
  const body = JSON.parse(String(push.init.body));
  assert.equal(body.p_mutation_id, 'test-installation:18');
  assert.equal(Object.hasOwn(body.p_value, 'dday_enabled'), false);
  assert.deepEqual(state.acked, [18]);
});

test('an old server schema is rejected before pushing or acknowledging D-Day edits', async () => {
  const { engine, state } = fixture({ schemaVersion: 1 });
  state.pending = [{ id: 19, entity: 'tasks', entityId: task.id, payload: task }];
  await assert.rejects(engine.syncOnce(), /스키마 업데이트/);
  assert.equal(state.pending.length, 1);
  assert.equal(state.acked.length, 0);
  assert.equal(state.requests.some(item => item.url.pathname.endsWith('slate_apply_change')), false);
});

test('an outdated task RPC receipt retains the local outbox for safe retry', async () => {
  const { engine, state } = fixture({ fetch: request => request.url.pathname.endsWith('slate_apply_change')
    ? response({ applied: true, row: { id: task.id } }) : response([]) });
  state.pending = [{ id: 20, entity: 'tasks', entityId: task.id, payload: task }];
  await assert.rejects(engine.syncOnce(), /저장 함수가 업데이트/);
  assert.equal(state.pending.length, 1);
  assert.equal(state.acked.length, 0);
});

test('pull refuses missing D-Day columns instead of merging a destructive false default', async () => {
  const { engine, state } = fixture({ fetch: request => request.url.pathname.endsWith('/tasks') && request.url.searchParams.get('select') === '*'
    ? response([{ ...toServerRow('tasks', task, true), owner_id: owner }]) : response([]) });
  await assert.rejects(engine.syncOnce(), /서버 D-Day 필드/);
  assert.equal(state.merges.length, 0);
});

test('time mapping preserves minute precision, midnight endpoint and legacy null defaults', () => {
  const timed = { ...task, scheduledStartMinute: 601, scheduledEndMinute: 1440 };
  const remote = toServerRow('tasks', timed);
  assert.equal(remote.scheduled_start_minute, 601);
  assert.equal(remote.scheduled_end_minute, 1440);
  assert.deepEqual(fromServerRow('tasks', remote).value, timed);
  const legacy = toServerRow('tasks', task, false, true);
  assert.equal(Object.hasOwn(legacy, 'scheduled_start_minute'), false);
  assert.equal((fromServerRow('tasks', legacy).value as Task).scheduledStartMinute, null);
  assert.equal((fromServerRow('tasks', legacy).value as Task).scheduledEndMinute, null);
  for (const [start, end] of [[null, 600], [600, null], [600, 600], [-1, 60], [600, 1441], [600.5, 660], ['600', 660]]) {
    assert.throws(() => fromServerRow('tasks', { ...remote, scheduled_start_minute: start, scheduled_end_minute: end }), /시간표/);
  }
  assert.throws(() => fromServerRow('tasks', { ...remote, scheduled_date: null }), /시간표/);
});

test('time block edits push and pull complete fields without changing ownership or other task content', async () => {
  const timed = { ...task, scheduledStartMinute: 600, scheduledEndMinute: 675 };
  const { engine, state } = fixture({ fetch: request => {
    if (request.url.pathname.endsWith('slate_apply_change')) return response({ applied: true, row: JSON.parse(String(request.init.body)).p_value });
    if (request.url.pathname.endsWith('/tasks') && !request.url.searchParams.has('id')) return response([{ ...toServerRow('tasks', timed), owner_id: owner }]);
    return response([]);
  } });
  state.pending = [{ id: 21, entity: 'tasks', entityId: timed.id, payload: timed }];
  await engine.syncOnce();
  assert.deepEqual(state.acked, [21]);
  assert.deepEqual((state.merges.at(-1) as { value: Task }).value, timed);
});

test('schema version two is refused before any time-block write or acknowledgement', async () => {
  const { engine, state } = fixture({ schemaVersion: 2 });
  state.pending = [{ id: 22, entity: 'tasks', entityId: task.id, payload: { ...task, scheduledStartMinute: 600, scheduledEndMinute: 660 } }];
  await assert.rejects(engine.syncOnce(), /시간표.*스키마 업데이트/);
  assert.equal(state.acked.length, 0);
  assert.equal(state.requests.some(request => request.url.pathname.endsWith('slate_apply_change')), false);
});

test('legacy v1 and v2 outbox revisions preserve their original absent-field wire hashes', async () => {
  for (const oldDday of [false, true]) {
    const { engine, state } = fixture();
    state.pending = [{ id: 23, entity: 'tasks', entityId: task.id, payload: task, legacyDdayMissing: oldDday, legacyScheduleTimeMissing: true }];
    if (oldDday) state.pending[0].payload = { ...task, ddayEnabled: false };
    await engine.syncOnce();
    const sent = JSON.parse(String(state.requests.find(r => r.url.pathname.endsWith('slate_apply_change'))!.init.body));
    assert.equal(sent.p_mutation_id, 'test-installation:23');
    assert.equal(Object.hasOwn(sent.p_value, 'scheduled_start_minute'), false);
    assert.equal(Object.hasOwn(sent.p_value, 'scheduled_end_minute'), false);
    assert.equal(Object.hasOwn(sent.p_value, 'dday_enabled'), !oldDday);
    assert.deepEqual(state.acked, [23]);
  }
});

test('missing or changed time fields in a successful receipt do not acknowledge the pending edit', async () => {
  for (const returned of [{ dday_enabled: true }, { ...toServerRow('tasks', task) }]) {
    const { engine, state } = fixture({ fetch: request => request.url.pathname.endsWith('slate_apply_change')
      ? response({ applied: true, row: returned }) : response([]) });
    state.pending = [{ id: 24, entity: 'tasks', entityId: task.id, payload: { ...task, scheduledStartMinute: 600, scheduledEndMinute: 660 } }];
    await assert.rejects(engine.syncOnce(), /시간표/);
    assert.equal(state.pending.length, 1);assert.equal(state.acked.length, 0);
  }
});

test('a pull without time columns is rejected without clearing local blocks', async () => {
  const { engine, state } = fixture({ fetch: request => request.url.pathname.endsWith('/tasks')
    ? response([{ ...toServerRow('tasks', task, false, true), owner_id: owner }]) : response([]) });
  await assert.rejects(engine.syncOnce(), /서버 시간표 필드/);
  assert.equal(state.merges.length, 0);
});

const locked = () => new Error('[SLATE_KEYCHAIN_LOCKED] 저장된 로그인 정보에 접근할 수 없어 동기화를 일시 중지했습니다.');

test('v4 host pauses before writes until its safe server migration is installed',async()=>{
  const {engine,state}=fixture({hostProtocol:4,schemaVersion:3});
  state.pending=[{id:51,entity:'tasks',entityId:task.id,payload:task}];
  await assert.rejects(engine.syncOnce(),/서버 업데이트/);
  assert.equal(state.pending.length,1);assert.equal(state.acked.length,0);
  assert.ok(state.requests.every(r=>r.url.pathname.endsWith('slate_schema_version')));
});
test('v4 host uses incremental RPC and stores its cursor without full-table polling',async()=>{
  const {engine,state,settings}=fixture({hostProtocol:4,schemaVersion:4,fetch:request=>{
    assert.ok(request.url.pathname.endsWith('slate_pull_changes'));
    return response({cursor:'12',has_more:false,changes:[]});
  }});
  await engine.syncOnce();assert.equal(settings.get('cache:cursor'),'12');
  const status=await engine.getStatus();assert.equal(status.conflictCount,0);assert.ok(status.lastSyncedAt);
  assert.equal(state.requests.filter(r=>r.url.pathname.endsWith('slate_pull_changes')).length,1);
});

test('unreadable config, binding or session pauses 100 background checks without another storage read or any upload', async () => {
  for (const protectedKey of ['sync.config', 'sync.binding', 'sync.session']) {
    const { engine, state, settings } = fixture({ beforeCall: (method, args) => {
      if (method === 'settings.get' && (args as { key: string }).key === protectedKey) throw locked();
    } });
    state.pending = [{ id: 25, entity: 'tasks', entityId: task.id, payload: task }];
    const before = new Map(settings);
    const first = await engine.getStatus();
    assert.equal(first.secureStorageBlocked, true);
    assert.equal(first.authenticated, false);
    assert.equal(first.pendingCount, 1);
    assert.doesNotMatch(first.lastError!, /SLATE_KEYCHAIN_LOCKED/);
    const readCount = state.calls.filter(item => item.method === 'settings.get').length;
    const statuses = await Promise.all(Array.from({ length: 100 }, (_, index) => index % 2 ? engine.syncOnce() : engine.getStatus()));
    assert.ok(statuses.every(status => status.secureStorageBlocked && !status.authenticated));
    await assert.rejects(engine.configure(config), /SLATE_KEYCHAIN_LOCKED/);
    await assert.rejects(engine.signIn('test@example.com', 'test-only-password'), /SLATE_KEYCHAIN_LOCKED/);
    await assert.rejects(engine.signOut(), /SLATE_KEYCHAIN_LOCKED/);
    assert.equal(state.calls.filter(item => item.method === 'settings.get').length, readCount);
    assert.equal(state.calls.filter(item => item.method === 'settings.set' || item.method === 'settings.retrySecureAccess').length, 0);
    assert.equal(state.requests.length, 0);
    assert.deepEqual(settings, before);
    assert.equal(state.pending.length, 1);
  }
});

test('only explicit secure retry clears the pause, coalesces concurrent clicks, and preserves account binding', async () => {
  let denied = true;
  const { engine, state, settings } = fixture({ beforeCall: (method, args) => {
    if (method === 'settings.get' && (args as { key: string }).key === 'sync.binding' && denied) throw locked();
  } });
  await engine.getStatus();
  assert.equal((await engine.retrySecureAccess()).secureStorageBlocked, true);
  assert.equal(state.calls.filter(item => item.method === 'settings.retrySecureAccess').length, 1);
  const reads = state.calls.filter(item => item.method === 'settings.get').length;
  denied = false;
  await engine.syncOnce();
  assert.equal(state.calls.filter(item => item.method === 'settings.get').length, reads, 'removing denial alone does not restart background access');
  const retry = engine.retrySecureAccess();
  assert.equal(engine.retrySecureAccess(), retry);
  const status = await retry;
  assert.equal(status.secureStorageBlocked, false);
  assert.equal(status.authenticated, true);
  assert.equal(status.lastError, null);
  assert.equal(state.calls.filter(item => item.method === 'settings.retrySecureAccess').length, 2);
  assert.equal(JSON.parse(settings.get('sync.binding')!).userId, owner);
  await engine.syncOnce();
  assert.ok(state.requests.some(item => item.url.pathname.endsWith('slate_schema_version')));
});

test('a denied refreshed-token write stops before any task request and stays paused', async () => {
  const { engine, state, settings } = fixture({ beforeCall: (method, args) => {
    if (method === 'settings.set' && (args as { key: string }).key === 'sync.session') throw locked();
  } });
  settings.set('sync.session', JSON.stringify(session(owner, 1)));
  state.pending = [{ id: 26, entity: 'tasks', entityId: task.id, payload: task }];
  const status = await engine.syncOnce();
  assert.equal(status.secureStorageBlocked, true);
  assert.equal(status.authenticated, false);
  assert.deepEqual(state.requests.map(item => item.url.pathname), ['/auth/v1/token']);
  for (let i = 0; i < 100; i++) await engine.syncOnce();
  assert.equal(state.requests.length, 1);
  assert.equal(state.pending.length, 1);
  assert.deepEqual(state.acked, []);
});

test('a denied settings write after sync prevents later automatic uploads and does not claim the time was saved', async () => {
  const { engine, state, settings } = fixture({ beforeCall: (method, args) => {
    if (method === 'settings.set' && (args as { key: string }).key === 'sync.lastSyncedAt') throw locked();
  } });
  settings.set('sync.lastSyncedAt', JSON.stringify(time));
  const status = await engine.syncOnce();
  assert.equal(status.secureStorageBlocked, true);
  assert.equal(status.lastSyncedAt, time);
  const requestCount = state.requests.length;
  state.pending = [{ id: 27, entity: 'tasks', entityId: task.id, payload: task }];
  for (let i = 0; i < 30; i++) await engine.syncOnce();
  assert.equal(state.requests.length, requestCount);
  assert.equal(state.pending.length, 1);
});

test('ordinary storage failures retain existing retry behavior and never invoke the Mac retry bridge', async () => {
  let transient = true;
  const { engine, state } = fixture({ beforeCall: method => {
    if (method === 'settings.get' && transient) { transient = false; throw new Error('temporary storage error'); }
  } });
  await assert.rejects(engine.getStatus(), /temporary storage error/);
  assert.equal((await engine.getStatus()).secureStorageBlocked, false);
  assert.equal((await engine.retrySecureAccess()).authenticated, true);
  await engine.syncOnce();
  assert.equal(state.calls.filter(item => item.method === 'settings.retrySecureAccess').length, 0);
});
test('legacy recovery refuses remote edits before any RPC or acknowledgment, including retries', async () => {
  const remote = { ...toServerRow('tasks', task), owner_id: owner, title: 'remote edit', updated_at: '2026-09-12T00:00:00Z' };
  const f = fixture({ fetch: request => {
    if (request.url.pathname === '/rest/v1/tasks' && !request.url.searchParams.has('id')) return response([remote]);
    if (request.url.pathname.includes('slate_apply_change')) throw Error('must never write');
    return response([]);
  }});
  f.settings.set('sync.lastSyncedAt', JSON.stringify(time));
  f.state.pending = [{ id: 1, entity: 'tasks', entityId: task.id, payload: task }];
  for (let retry = 0; retry < 2; retry++) {
    await assert.rejects(f.engine.syncOnce(), /양쪽에서 변경된 항목 1개/);
    assert.equal(f.state.pending.length, 1);
    assert.equal(f.state.acked.length, 0);
    assert.equal(f.settings.get('sync.lastSyncedAt'), JSON.stringify(time));
  }
  assert.equal(f.state.requests.filter(r => r.url.pathname.includes('slate_apply_change')).length, 0);
});

test('legacy recovery permits identical rows despite server timestamp normalization', async () => {
  let writes = 0;
  const remote = { ...toServerRow('tasks', task), owner_id: owner, completed_at: '2026-09-11T00:00:00+00:00', updated_at: '2026-09-12T00:00:00Z' };
  const f = fixture({ fetch: request => {
    if (request.url.pathname === '/rest/v1/tasks' && !request.url.searchParams.has('id')) return response([remote]);
    if (request.url.pathname.includes('slate_apply_change')) { writes++; return response({ applied: true, row: remote }); }
    return response([]);
  }});
  f.settings.set('sync.lastSyncedAt', JSON.stringify(time));
  f.state.pending = [{ id: 1, entity: 'tasks', entityId: task.id, payload: { ...task, completedAt: time } }];
  await f.engine.syncOnce();assert.equal(writes, 1);assert.equal(f.state.pending.length, 0);
});

test('legacy recovery stops on malformed or cross-account preflight before writes', async () => {
  for (const row of [{ ...toServerRow('tasks', task), owner_id: otherOwner }, { ...toServerRow('tasks', task), owner_id: owner, updated_at: 'bad' }]) {
    const f = fixture({ fetch: request => request.url.pathname === '/rest/v1/tasks' ? response([row]) : response([]) });
    f.settings.set('sync.lastSyncedAt', JSON.stringify(time));
    f.state.pending = [{ id: 1, entity: 'tasks', entityId: task.id, payload: task }];
    await assert.rejects(f.engine.syncOnce());assert.equal(f.state.pending.length, 1);
    assert.equal(f.state.requests.filter(r => r.url.pathname.includes('slate_apply_change')).length, 0);
  }
});
