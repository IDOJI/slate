import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { before, after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

// Execute the exact distributed schema in an ephemeral, in-memory PostgreSQL
// WASM engine. Auth roles and auth.uid are modeled locally; no Supabase project,
// API key, real account, or on-disk database is used by this test suite.
const db = new PGlite();
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const schema = await readFile(new URL('../../supabase/schema.sql', import.meta.url), 'utf8');
const category = (id, name = id) => ({ id, name, sort_key: '0000000001', created_at: '2026-01-01T00:00:00Z', deleted_at: null });
const task = (id, categoryId = 'inbox') => ({
  id, category_id: categoryId, section_id: null, title: id, notes: '한글 메모',
  sort_key: '500000000000000000000000000000', scheduled_date: '2026-09-11', deadline_date: '2026-09-15',
  scheduled_start_minute: null, scheduled_end_minute: null,
  dday_enabled: true,
  completed_at: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2099-12-31T00:00:00Z', deleted_at: null,
});
const rpc = async (entity, mutationId, value) => (await db.query('select public.slate_apply_change($1,$2,$3::jsonb) as result', [entity, mutationId, JSON.stringify(value)])).rows[0].result;
async function asUser(userId, work) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId ?? '']);
  await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`);
  try { return await work(); }
  finally { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub','',false)"); }
}

const authBootstrap = `
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema public,auth to anon,authenticated;
    insert into auth.users(id) values('${A}'),('${B}');
  `;
const oldTables = schema.slice(schema.indexOf('create table if not exists public.categories'), schema.indexOf('-- The full file'))
  .replace(/^\s*scheduled_start_minute integer,\r?\n/m, '')
  .replace(/^\s*scheduled_end_minute integer,\r?\n/m, '');
const receiptTable = schema.slice(schema.indexOf('create table if not exists public.slate_mutation_receipts'), schema.indexOf('alter table public.categories enable'));
before(async () => {
  await db.exec(authBootstrap);
  // Seed the actual v1 table shape before applying the distributed v3 upgrade.
  await db.exec(oldTables.replace(/^\s*dday_enabled boolean not null default false,\r?\n/m, '') + receiptTable);
  await db.query("insert into public.categories(owner_id,id,name,sort_key) values($1,'inbox','Original inbox','a0')", [A]);
  await db.query("insert into public.tasks(owner_id,id,category_id,title,notes,sort_key,deadline_date) values($1,'v1-retained','inbox','원래 할 일','이전 메모','a1','2026-09-15')", [A]);
  await db.query("insert into public.slate_mutation_receipts(owner_id,mutation_id,entity,entity_id,payload_hash) values($1,'old-receipt','tasks','v1-retained','original-hash')", [A]);
  await db.exec(schema);
});
after(async () => { await db.close(); });

test('distributed schema executes and can be applied a second time without losing rows', async () => {
  await asUser(A, () => rpc('categories', 'initial-category', category('retained')));
  await db.exec(schema);
  const rows = await asUser(A, async () => (await db.query("select id from public.categories where id='retained'")).rows);
  assert.equal(rows.length, 1);
});

test('v1 schema migration retains existing data and receipts while defaulting D-Day off', async () => {
  const row = (await db.query("select title,notes,dday_enabled,deadline_date::text as deadline_date,scheduled_start_minute,scheduled_end_minute from public.tasks where id='v1-retained'")).rows[0];
  assert.deepEqual(row, { title: '원래 할 일', notes: '이전 메모', dday_enabled: false, deadline_date: '2026-09-15', scheduled_start_minute: null, scheduled_end_minute: null });
  assert.equal((await db.query("select payload_hash from public.slate_mutation_receipts where mutation_id='old-receipt'")).rows[0].payload_hash, 'original-hash');
  assert.equal((await asUser(A, () => db.query('select public.slate_schema_version() as version'))).rows[0].version, 3);
});

test('RLS and composite primary keys isolate identical row IDs across accounts', async () => {
  await asUser(A, () => rpc('categories', 'same-id-a', category('same-id', 'Account A')));
  await asUser(B, () => rpc('categories', 'same-id-b', category('same-id', 'Account B')));
  for (const [owner, expected] of [[A, 'Account A'], [B, 'Account B']]) {
    await asUser(owner, async () => {
      const rows = (await db.query("select owner_id,name from public.categories where id='same-id'")).rows;
      assert.deepEqual(rows, [{ owner_id: owner, name: expected }]);
      const foreign = (await db.query('select * from public.categories where owner_id=$1', [owner === A ? B : A])).rows;
      assert.equal(foreign.length, 0);
    });
  }
});

test('RPC takes ownership from auth.uid and ignores client-supplied owner_id', async () => {
  const result = await asUser(A, () => rpc('tasks', 'owner-spoof', { ...task('spoofed-owner'), owner_id: B }));
  assert.equal(result.row.owner_id, A);
  const rows = await asUser(B, async () => (await db.query("select id from public.tasks where id='spoofed-owner'")).rows);
  assert.equal(rows.length, 0);
});

test('duplicate receipt cannot overwrite a newer same-account device edit', async () => {
  const first = task('retry-task');
  await asUser(A, async () => {
    await rpc('tasks', 'device-one:1', first);
    const newer = await rpc('tasks', 'device-two:1', { ...first, title: 'second device wins' });
    const duplicate = await rpc('tasks', 'device-one:1', first);
    assert.equal(duplicate.duplicate, true);
    const rows = (await db.query("select title,updated_at::text as updated_at from public.tasks where id='retry-task'")).rows;
    assert.equal(rows[0].title, 'second device wins');
    const unchanged = (await db.query("select updated_at=$1::timestamptz as same from public.tasks where id='retry-task'", [newer.row.updated_at])).rows[0].same;
    assert.equal(unchanged, true);
    await assert.rejects(rpc('tasks', 'device-one:1', { ...first, title: 'ID reused' }), /Mutation ID reused/);
  });
});

test('server LWW timestamps ignore device clock and preserve original creation timestamp', async () => {
  await asUser(A, async () => {
    const first = await rpc('tasks', 'time:1', task('timestamp-task'));
    assert.ok(new Date(first.row.updated_at).getUTCFullYear() < 2099);
    const next = await rpc('tasks', 'time:2', { ...task('timestamp-task'), title: 'latest arrival', created_at: '2030-01-01T00:00:00Z', updated_at: '1900-01-01T00:00:00Z' });
    assert.equal(next.row.created_at, first.row.created_at);
    const ordered = (await db.query("select updated_at > $1::timestamptz as later from public.tasks where id='timestamp-task'", [first.row.updated_at])).rows[0].later;
    assert.equal(ordered, true);
    assert.equal(next.row.title, 'latest arrival');
  });
});

test('foreign-key and validation failures roll back row writes and mutation receipts', async () => {
  await asUser(B, () => rpc('categories', 'private-parent', category('only-b')));
  await asUser(A, async () => {
    await assert.rejects(rpc('tasks', 'bad-parent:1', task('bad-parent', 'only-b')), /foreign key/);
    await assert.rejects(rpc('tasks', 'bad-date:1', { ...task('bad-date'), scheduled_date: '2026-02-30' }), /date|range/i);
    await assert.rejects(rpc('tasks', 'bad-title:1', { ...task('bad-title'), title: '' }), /check constraint/);
    await assert.rejects(rpc('not-a-table', 'bad-entity:1', task('bad-entity')), /Invalid entity/);
    await assert.rejects(rpc('categories', 'inbox-trash:1', { ...category('inbox'), deleted_at: '2026-09-11T00:00:00Z' }), /Inbox cannot/);
  });
  const receipts = (await db.query("select mutation_id from public.slate_mutation_receipts where mutation_id in ('bad-parent:1','bad-date:1','bad-title:1','bad-entity:1','inbox-trash:1')")).rows;
  assert.equal(receipts.length, 0);
  const tasks = (await db.query("select id from public.tasks where id in ('bad-parent','bad-date','bad-title','bad-entity')")).rows;
  assert.equal(tasks.length, 0);
});

test('anonymous access, direct writes, hard deletion and receipt reads are forbidden', async () => {
  await asUser(null, async () => {
    await assert.rejects(db.query('select * from public.tasks'), /permission denied/);
    await assert.rejects(rpc('tasks', 'anon:1', task('anon-task')), /permission denied/);
  });
  await asUser(A, async () => {
    await assert.rejects(db.query("delete from public.tasks where id='retry-task'"), /permission denied/);
    await assert.rejects(db.query("update public.tasks set title='bypass' where id='retry-task'"), /permission denied/);
    await assert.rejects(db.query('select * from public.slate_mutation_receipts'), /permission denied/);
    assert.equal((await db.query("select title from public.tasks where id='retry-task'")).rows[0].title, 'second device wins');
  });
});

test('tombstone and restore upserts retain rows and all task content', async () => {
  await asUser(A, async () => {
    const original = task('recoverable-task');
    await rpc('tasks', 'trash:1', original);
    await rpc('tasks', 'trash:2', { ...original, deleted_at: '2026-09-11T00:00:00Z' });
    const trashed = (await db.query("select title,notes,dday_enabled,deleted_at is not null as trashed from public.tasks where id='recoverable-task'")).rows[0];
    assert.equal(trashed.trashed, true);
    assert.equal(trashed.notes, original.notes);
    assert.equal(trashed.dday_enabled, true);
    await rpc('tasks', 'trash:3', original);
    const restored = (await db.query("select title,notes,deleted_at from public.tasks where id='recoverable-task'")).rows[0];
    assert.deepEqual(restored, { title: original.title, notes: original.notes, deleted_at: null });
  });
});

test('D-Day RPC round trip preserves flags across old-client updates and supports explicit disable', async () => {
  await asUser(A, async () => {
    const current = task('dday-compatible');
    const saved = await rpc('tasks', 'dday:1', current);
    assert.equal(saved.row.dday_enabled, true);
    const { dday_enabled: _omitted, ...legacy } = current;
    const edited = await rpc('tasks', 'dday:2', { ...legacy, title: 'old client edit' });
    assert.equal(edited.row.title, 'old client edit');
    assert.equal(edited.row.dday_enabled, true);
    const oldInsert = await rpc('tasks', 'dday:3', { ...legacy, id: 'legacy-dday-insert' });
    assert.equal(oldInsert.row.dday_enabled, false);
    const disabled = await rpc('tasks', 'dday:4', { ...current, dday_enabled: false, deadline_date: null });
    assert.equal(disabled.row.dday_enabled, false);
    assert.equal(disabled.row.deadline_date, null);
  });
});

test('D-Day invalid flags and missing deadlines roll back data plus receipts', async () => {
  await asUser(A, async () => {
    await assert.rejects(rpc('tasks', 'dday-invalid:1', { ...task('invalid-dday'), deadline_date: null }), /slate_dday_requires_deadline/);
    await assert.rejects(rpc('tasks', 'dday-invalid:2', { ...task('invalid-dday'), dday_enabled: 'true' }), /JSON boolean/);
    await assert.rejects(rpc('tasks', 'dday-invalid:3', { ...task('invalid-dday'), dday_enabled: 1 }), /JSON boolean/);
    await assert.rejects(rpc('tasks', 'dday-invalid:4', { ...task('invalid-dday'), dday_enabled: null }), /JSON boolean/);
    const active = task('legacy-deadline-protection');
    await rpc('tasks', 'dday-valid:1', active);
    const { dday_enabled: _omitted, ...legacy } = active;
    await assert.rejects(rpc('tasks', 'dday-invalid:5', { ...legacy, deadline_date: null }), /slate_dday_requires_deadline/);
  });
  assert.equal((await db.query("select * from public.tasks where id='invalid-dday'")).rows.length, 0);
  assert.equal((await db.query("select * from public.slate_mutation_receipts where mutation_id like 'dday-invalid:%'")).rows.length, 0);
});

test('legacy wire payload receipt remains retryable after the schema upgrade', async () => {
  const { dday_enabled: _omitted, ...legacy } = task('legacy-retry');
  await asUser(A, async () => {
    await rpc('tasks', 'legacy-retry:1', legacy);
    await rpc('tasks', 'legacy-retry:2', { ...legacy, dday_enabled: true });
    const duplicate = await rpc('tasks', 'legacy-retry:1', legacy);
    assert.equal(duplicate.duplicate, true);
    assert.equal((await db.query("select dday_enabled from public.tasks where id='legacy-retry'")).rows[0].dday_enabled, true);
  });
});

test('v2 to v3 upgrade preserves D-Day rows and receipt history with null time defaults', async () => {
  const previous = new PGlite();
  try {
    await previous.exec(authBootstrap + oldTables + receiptTable);
    await previous.query("insert into public.categories(owner_id,id,name,sort_key) values($1,'inbox','v2 inbox','a0')", [A]);
    await previous.query("insert into public.tasks(owner_id,id,category_id,title,notes,sort_key,scheduled_date,deadline_date,dday_enabled) values($1,'v2-retained','inbox','시간 없는 기존 할 일','기존 메모','a1','2026-09-11','2026-09-15',true)", [A]);
    await previous.query("insert into public.slate_mutation_receipts(owner_id,mutation_id,entity,entity_id,payload_hash) values($1,'v2-receipt','tasks','v2-retained','unchanged-v2-hash')", [A]);
    await previous.exec(schema);
    await previous.exec(schema);
    assert.deepEqual((await previous.query("select title,notes,dday_enabled,scheduled_start_minute,scheduled_end_minute from public.tasks where id='v2-retained'")).rows, [{ title: '시간 없는 기존 할 일', notes: '기존 메모', dday_enabled: true, scheduled_start_minute: null, scheduled_end_minute: null }]);
    assert.equal((await previous.query("select payload_hash from public.slate_mutation_receipts where mutation_id='v2-receipt'")).rows[0].payload_hash, 'unchanged-v2-hash');
    assert.equal((await previous.query('select public.slate_schema_version() as version')).rows[0].version, 3);
  } finally { await previous.close(); }
});

test('time RPC preserves integer minutes and existing ranges across legacy edits, with explicit clear', async () => {
  await asUser(A, async () => {
    const current = { ...task('time-compatible'), scheduled_start_minute: 601, scheduled_end_minute: 1440 };
    const first = await rpc('tasks', 'schedule:1', current);
    assert.equal(first.row.scheduled_start_minute, 601);
    assert.equal(first.row.scheduled_end_minute, 1440);
    const { scheduled_start_minute: _start, scheduled_end_minute: _end, ...legacy } = current;
    const edited = await rpc('tasks', 'schedule:2', { ...legacy, title: 'old version title edit' });
    assert.equal(edited.row.title, 'old version title edit');
    assert.equal(edited.row.scheduled_start_minute, 601);
    assert.equal(edited.row.scheduled_end_minute, 1440);
    const inserted = await rpc('tasks', 'schedule:3', { ...legacy, id: 'legacy-time-insert' });
    assert.equal(inserted.row.scheduled_start_minute, null);
    assert.equal(inserted.row.scheduled_end_minute, null);
    await assert.rejects(rpc('tasks', 'schedule-invalid-date:1', { ...legacy, scheduled_date: null }), /slate_schedule_time_range/);
    const cleared = await rpc('tasks', 'schedule:4', { ...current, scheduled_start_minute: null, scheduled_end_minute: null, scheduled_date: null });
    assert.equal(cleared.row.scheduled_start_minute, null);
    assert.equal(cleared.row.scheduled_end_minute, null);
    assert.equal(cleared.row.scheduled_date, null);
  });
});

test('invalid minute pairs, types and dates roll back tasks and receipts', async () => {
  const invalid = [
    [null, 60], [60, null], [-1, 60], [60, 60], [61, 60], [60, 1441],
    [60.5, 90], ['60', 90], [true, 90], [60, {}],
  ];
  await asUser(A, async () => {
    for (const [index, [start, end]] of invalid.entries()) {
      await assert.rejects(rpc('tasks', `schedule-invalid:${index}`, { ...task('invalid-time'), scheduled_start_minute: start, scheduled_end_minute: end }), /schedule|integer/i);
    }
    const partial = { ...task('invalid-time'), scheduled_start_minute: 60 };
    delete partial.scheduled_end_minute;
    await assert.rejects(rpc('tasks', 'schedule-invalid:partial', partial), /required together/);
    await assert.rejects(rpc('tasks', 'schedule-invalid:date', { ...task('invalid-time'), scheduled_start_minute: 0, scheduled_end_minute: 1, scheduled_date: null }), /slate_schedule_time_range/);
  });
  assert.equal((await db.query("select id from public.tasks where id='invalid-time'")).rows.length, 0);
  assert.equal((await db.query("select mutation_id from public.slate_mutation_receipts where mutation_id like 'schedule-invalid:%' or mutation_id='schedule-invalid-date:1'")).rows.length, 0);
});

test('timed tombstones and restores retain ranges and remain isolated by RLS', async () => {
  await asUser(A, async () => {
    const current = { ...task('timed-restorable'), scheduled_start_minute: 0, scheduled_end_minute: 1 };
    await rpc('tasks', 'schedule-trash:1', current);
    const trashed = await rpc('tasks', 'schedule-trash:2', { ...current, deleted_at: '2026-09-11T00:00:00Z' });
    assert.equal(trashed.row.scheduled_start_minute, 0);
    assert.equal(trashed.row.scheduled_end_minute, 1);
    assert.notEqual(trashed.row.deleted_at, null);
    const restored = await rpc('tasks', 'schedule-trash:3', current);
    assert.equal(restored.row.scheduled_start_minute, 0);
    assert.equal(restored.row.scheduled_end_minute, 1);
    assert.equal(restored.row.deleted_at, null);
  });
  assert.equal((await asUser(B, () => db.query("select * from public.tasks where id='timed-restorable'"))).rows.length, 0);
});

test('v2 receipt replay cannot erase time ranges added by another device', async () => {
  const { scheduled_start_minute: _start, scheduled_end_minute: _end, ...legacy } = task('legacy-time-retry');
  await asUser(A, async () => {
    await rpc('tasks', 'legacy-time-retry:1', legacy);
    await rpc('tasks', 'legacy-time-retry:2', { ...legacy, scheduled_start_minute: 540, scheduled_end_minute: 601 });
    const duplicate = await rpc('tasks', 'legacy-time-retry:1', legacy);
    assert.equal(duplicate.duplicate, true);
    assert.deepEqual((await db.query("select scheduled_start_minute,scheduled_end_minute from public.tasks where id='legacy-time-retry'")).rows, [{ scheduled_start_minute: 540, scheduled_end_minute: 601 }]);
  });
});
