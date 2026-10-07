import assert from 'node:assert/strict';
import test from 'node:test';
import { active, addDays, between, compare, createCategory, createSection, dateKey, dayDifference, dDay, moveSection, moveTask, moveTaskInView, newTask, orderedGroups, restoreGroup, restoreTask, tombstone, visibleTasks } from '../src/domain';
import type { Category, Change, Section, Snapshot, Task, View } from '../src/types';

const now = '2026-09-11T00:00:00.000Z';
const key = (n: number | bigint) => String(n).padStart(30, '0');
const category = (id: string, sortKey = '0000000000'): Category => ({ id, name: id, sortKey, createdAt: now, updatedAt: now, deletedAt: null });
const section = (id: string, sortKey: string, categoryId = 'work'): Section => ({ ...category(id, sortKey), categoryId });
const task = (id: string, sortKey: string, sectionId: string | null = null, patch: Partial<Task> = {}): Task => ({
  id, categoryId: 'work', sectionId, title: id, notes: '', sortKey, createdAt: now, updatedAt: now,
  deletedAt: null, completedAt: null, scheduledDate: null, scheduledStartMinute:null, scheduledEndMinute:null, deadlineDate: null, ddayEnabled: false, ...patch,
});
const snapshot = (tasks: Task[] = []): Snapshot => ({
  categories: [category('inbox', 'a0'), category('work')],
  sections: [section('alpha', key(10)), section('empty', key(20)), section('beta', key(30))], tasks,
});
const apply = (data: Snapshot, changes: Change[]): Snapshot => {
  const result = structuredClone(data);
  for (const { entity, value } of changes) {
    const rows = result[entity] as (Category | Section | Task)[];
    const index = rows.findIndex(row => row.id === value.id);
    if (index < 0) rows.push(value); else rows[index] = value;
  }
  return result;
};
const ids = (data: Snapshot, sectionId: string | null) => active(data.tasks).filter(item => item.sectionId === sectionId && !item.completedAt).map(item => item.id);

test('fractional keys sort lexically, reserve strict gaps and signal exhaustion', () => {
  const middle = between(null, null)!;
  assert.equal(middle.length, 30);
  const lower = between(null, middle)!, upper = between(middle, null)!;
  assert.ok(lower < middle && middle < upper);
  assert.equal(between(key(1), key(2)), null);
  assert.equal(between(null, key(1)), null);
  assert.equal(between(key(999999999999999999999999999999n), null), null);
  assert.equal(between(key(4), key(3)), null);
});

test('new task is inserted immediately after selected task and at group top without selection', () => {
  const data = snapshot([task('a', key(100), 'alpha'), task('b', key(200), 'alpha'), task('c', key(300), 'alpha'), task('elsewhere', key(150), 'beta')]);
  const selected = newTask(data, { categoryId: 'work', sectionId: 'alpha', afterId: 'b' }, '  새 작업  ');
  assert.equal(selected.task.title, '새 작업');
  assert.equal(selected.changes.length, 1);
  assert.deepEqual(ids(apply(data, selected.changes), 'alpha'), ['a', 'b', selected.task.id, 'c']);
  const top = newTask(data, { categoryId: 'work', sectionId: 'alpha' }, 'first');
  assert.deepEqual(ids(apply(data, top.changes), 'alpha'), [top.task.id, 'a', 'b', 'c']);
});

test('exhausted insertion gap rebalances the group without changing order or unrelated tasks', () => {
  const data = snapshot([task('a', key(1), 'alpha'), task('b', key(2), 'alpha'), task('other', key(1), 'beta')]);
  const result = newTask(data, { categoryId: 'work', sectionId: 'alpha', afterId: 'a' }, 'between');
  const changed = apply(data, result.changes);
  assert.equal(result.changes.length, 3);
  assert.deepEqual(ids(changed, 'alpha'), ['a', result.task.id, 'b']);
  assert.deepEqual(changed.tasks.find(item => item.id === 'other'), data.tasks.find(item => item.id === 'other'));
  const group = active(changed.tasks).filter(item => item.sectionId === 'alpha');
  assert.equal(new Set(group.map(item => item.sortKey)).size, 3);
  assert.ok(group.every(item => /^\d{30}$/.test(item.sortKey)));
});

test('moving within a section changes only the moved row and preserves identity', () => {
  const data = snapshot([task('a', key(100), 'alpha'), task('b', key(200), 'alpha'), task('c', key(300), 'alpha')]);
  const down = moveTask(data, 'b', 1);
  assert.equal(down.length, 1);
  assert.deepEqual(ids(apply(data, down), 'alpha'), ['a', 'c', 'b']);
  const up = moveTask(data, 'b', -1);
  assert.deepEqual(ids(apply(data, up), 'alpha'), ['b', 'a', 'c']);
  assert.equal(down[0].value.id, 'b');
});

test('section boundaries cross both ways and include empty sections and the unsectioned group', () => {
  let data = snapshot([task('loose', key(100)), task('a', key(100), 'alpha'), task('b', key(100), 'beta')]);
  assert.deepEqual(orderedGroups(data, 'work'), [null, 'alpha', 'empty', 'beta']);
  data = apply(data, moveTask(data, 'loose', 1));
  assert.deepEqual(ids(data, 'alpha'), ['loose', 'a']);
  data = apply(data, moveTask(data, 'loose', -1));
  assert.deepEqual(ids(data, null), ['loose']);
  assert.deepEqual(moveTask(data, 'loose', -1), []);
  data = apply(data, moveTask(data, 'a', 1));
  assert.deepEqual(ids(data, 'empty'), ['a']);
  data = apply(data, moveTask(data, 'a', 1));
  assert.deepEqual(ids(data, 'beta'), ['a', 'b']);
  data = apply(data, moveTask(data, 'a', -1));
  assert.deepEqual(ids(data, 'empty'), ['a']);
  data = apply(data, moveTask(data, 'a', -1));
  assert.deepEqual(ids(data, 'alpha'), ['a']);
  assert.deepEqual(moveTask(data, 'b', 1), []);
});

test('completed and trashed tasks are not reordered and do not block an active move', () => {
  const data = snapshot([task('a', key(100), 'alpha'), task('done', key(200), 'alpha', { completedAt: now }), task('trashed', key(250), 'alpha', { deletedAt: now }), task('b', key(300), 'alpha')]);
  assert.deepEqual(moveTask(data, 'done', 1), []);
  assert.deepEqual(moveTask(data, 'trashed', -1), []);
  assert.deepEqual(moveTask(data, 'missing', 1), []);
  assert.deepEqual(ids(apply(data, moveTask(data, 'a', 1)), 'alpha'), ['b', 'a']);
});

test('moving into an exhausted gap rebalances only destination rows', () => {
  const data = snapshot([task('a', key(10), 'alpha'), task('b', key(1), 'empty'), task('other', key(100), 'beta')]);
  const changes = moveTask(data, 'a', 1);
  assert.deepEqual(changes.map(change => change.value.id).sort(), ['a', 'b']);
  assert.deepEqual(ids(apply(data, changes), 'empty'), ['a', 'b']);
});

test('repeated downward then upward moves preserve all tasks and group membership', () => {
  const original = snapshot([task('a', key(1)), task('b', key(2)), task('c', key(1), 'alpha'), task('d', key(2), 'alpha'), task('e', key(1), 'beta')]);
  let data = original;
  for (let i = 0; i < 7; i++) data = apply(data, moveTask(data, 'a', 1));
  assert.deepEqual(ids(data, 'beta'), ['e', 'a']);
  for (let i = 0; i < 7; i++) data = apply(data, moveTask(data, 'a', -1));
  assert.deepEqual(ids(data, null), ['a', 'b']);
  assert.deepEqual(data.tasks.map(item => item.id).sort(), original.tasks.map(item => item.id).sort());
  assert.equal(new Set(data.tasks.map(item => item.id)).size, original.tasks.length);
});

test('category keyboard ordering follows visual section groups, then each fractional order', () => {
  const data = snapshot([task('beta', key(1), 'beta'), task('alpha-later', key(300), 'alpha'), task('loose', key(500)), task('alpha-first', key(100), 'alpha')]);
  assert.deepEqual(visibleTasks(data, 'category:work').map(item => item.id), ['loose', 'alpha-first', 'alpha-later', 'beta']);
  const tied = [task('b', key(1)), task('a', key(1))].sort(compare);
  assert.deepEqual(tied.map(item => item.id), ['a', 'b']);
});

test('Today includes planned and deadline dates, Upcoming groups plans, and Calendar keeps deadline-only tasks', () => {
  const data = snapshot([
    task('today', key(1), null, { scheduledDate: '2026-09-11' }),
    task('overdue', key(900), null, { scheduledDate: '2026-09-10' }),
    task('future-late', key(1), null, { scheduledDate: '2027-01-01' }),
    task('future-near', key(900), null, { scheduledDate: '2026-09-12' }),
    task('deadline-only', key(1), null, { deadlineDate: '2026-09-11' }),
    task('complete', key(500), null, { scheduledDate: '2026-09-11', completedAt: now }),
  ]);
  assert.deepEqual(visibleTasks(data, 'today', '2026-09-11').map(item => item.id), ['overdue', 'deadline-only', 'today']);
  assert.deepEqual(visibleTasks(data, 'upcoming', '2026-09-11').map(item => item.id), ['future-near', 'future-late']);
  assert.deepEqual(visibleTasks(data, 'calendar', '2026-09-11', '2026-09-11').map(item => item.id), ['today', 'deadline-only']);
  assert.deepEqual(visibleTasks(data, 'completed').map(item => item.id), ['complete']);
});

test('calendar arithmetic handles leap days and year boundaries across DST changes', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    assert.equal(addDays('2026-03-07', 2), '2026-03-09');
    assert.equal(dayDifference('2026-03-09', '2026-03-07'), 2);
    assert.equal(addDays('2026-10-31', 2), '2026-11-02');
    assert.equal(dayDifference('2026-11-02', '2026-10-31'), 2);
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2027-01-01', -1), '2026-12-31');
    assert.equal(addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(addDays('2028-02-29', 1), '2028-03-01');
    assert.equal(dateKey(new Date(2026, 8, 11, 23, 59)), '2026-09-11');
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test('D-Day distinguishes future/today/past deadlines and hides completed or absent deadlines', () => {
  const item = task('a', key(1), null, {ddayEnabled:true});
  assert.equal(dDay(item, '2026-09-11'), '');
  assert.equal(dDay({ ...item, deadlineDate: '2026-09-15' }, '2026-09-11'), 'D-4');
  assert.equal(dDay({ ...item, deadlineDate: '2026-09-11' }, '2026-09-11'), 'D-Day');
  assert.equal(dDay({ ...item, deadlineDate: '2026-09-10' }, '2026-09-11'), 'D+1');
  assert.equal(dDay({ ...item, deadlineDate: '2026-09-11', completedAt: now }, '2026-09-11'), '');
  assert.equal(dDay({ ...item, deadlineDate: '2026-09-11', ddayEnabled: false }, '2026-09-11'), '');
});

test('D-Day view includes only opted-in active tasks and sorts overdue through future dates', () => {
  const data = snapshot([
    task('future', key(1), 'alpha', {deadlineDate:'2026-12-01',ddayEnabled:true}),
    task('overdue', key(900), 'beta', {deadlineDate:'2026-09-01',ddayEnabled:true}),
    task('today', key(500), null, {deadlineDate:'2026-09-11',ddayEnabled:true}),
    task('deadline-only', key(2), null, {deadlineDate:'2026-09-01'}),
    task('complete', key(3), null, {deadlineDate:'2026-09-01',ddayEnabled:true,completedAt:now}),
    task('no-date', key(4), null, {ddayEnabled:true}),
    task('trashed', key(5), null, {deadlineDate:'2026-09-01',ddayEnabled:true,deletedAt:now}),
    task('missing-category', key(6), null, {categoryId:'missing',deadlineDate:'2026-09-01',ddayEnabled:true}),
    task('missing-section', key(7), 'missing', {deadlineDate:'2026-09-01',ddayEnabled:true}),
    task('parent-trashed', key(8), 'empty', {deadlineDate:'2026-09-01',ddayEnabled:true}),
  ]);
  data.sections.find(s=>s.id==='empty')!.deletedAt=now;
  assert.deepEqual(visibleTasks(data,'dday','2026-09-11').map(t=>t.id),['overdue','today','future']);
  data.tasks.forEach(t=>t.notes='shared needle');
  assert.deepEqual(visibleTasks(data,'dday','2026-09-11','2026-09-11','needle').map(t=>t.id),['overdue','today','future']);
});

test('new tasks accept parsed dates and D-Day opt-in without changing schedule semantics', () => {
  const data=snapshot();
  const ordinary=newTask(data,{categoryId:'work',sectionId:null},'ordinary').task;
  assert.equal(ordinary.ddayEnabled,false);
  assert.equal(ordinary.deadlineDate,null);
  const countdown=newTask(data,{categoryId:'work',sectionId:'alpha',scheduledDate:'2026-09-11',deadlineDate:'2026-10-11',ddayEnabled:true},'study').task;
  assert.equal(countdown.scheduledDate,'2026-09-11');
  assert.equal(countdown.deadlineDate,'2026-10-11');
  assert.equal(dDay(countdown,'2026-09-11'),'D-30');
});

test('moving a section moves its full visual block and never rewrites its children', () => {
  const data=snapshot([
    task('loose',key(50)),task('alpha-first',key(1),'alpha'),task('alpha-second',key(2),'alpha'),
    task('alpha-done',key(3),'alpha',{completedAt:now}),task('alpha-trash',key(4),'alpha',{deletedAt:now}),
    task('beta-task',key(1),'beta'),
  ]);
  data.sections=data.sections.map((s,i)=>({...s,sortKey:String(i).padStart(10,'0')}));
  const changes=moveSection(data,'alpha',1),moved=apply(data,changes);
  assert.equal(changes.length,2);
  assert.ok(changes.every(c=>c.entity==='sections'));
  assert.deepEqual(orderedGroups(moved,'work'),[null,'empty','alpha','beta']);
  assert.deepEqual(moved.tasks,data.tasks);
  const bottom=apply(moved,moveSection(moved,'alpha',1));
  assert.deepEqual(visibleTasks(bottom,'category:work').map(t=>t.id),['loose','beta-task','alpha-first','alpha-second']);
  const reversed=apply(bottom,moveSection(bottom,'alpha',-1));
  assert.deepEqual(orderedGroups(reversed,'work'),[null,'empty','alpha','beta']);
  assert.deepEqual(reversed.tasks,data.tasks);
});

test('section movement respects category edges, tombstones and empty groups', () => {
  const data=snapshot();
  data.sections.push(section('foreign','0000000000','inbox'),{...section('removed',key(15)),deletedAt:now});
  assert.deepEqual(moveSection(data,'alpha',-1),[]);
  assert.deepEqual(moveSection(data,'beta',1),[]);
  assert.deepEqual(moveSection(data,'removed',1),[]);
  assert.deepEqual(moveSection(data,'missing',1),[]);
  assert.deepEqual(moveSection(data,'foreign',-1),[]);
  const moved=apply(data,moveSection(data,'empty',-1));
  assert.deepEqual(orderedGroups(moved,'work'),[null,'empty','alpha','beta']);
  assert.deepEqual(moved.sections.find(s=>s.id==='foreign'),data.sections.find(s=>s.id==='foreign'));
  assert.deepEqual(moved.sections.find(s=>s.id==='removed'),data.sections.find(s=>s.id==='removed'));
  data.categories.find(c=>c.id==='work')!.deletedAt=now;
  assert.deepEqual(moveSection(data,'alpha',1),[]);
});

test('tied section keys are repaired atomically while preserving the requested order', () => {
  const data=snapshot([task('child',key(1),'alpha')]);
  data.sections=[section('alpha','0000000001'),section('beta','0000000001'),section('gamma','0000000001'),section('foreign','0000000001','inbox')];
  const changes=moveSection(data,'beta',-1),moved=apply(data,changes);
  assert.deepEqual(changes.map(c=>c.value.id),['beta','alpha','gamma']);
  assert.deepEqual(orderedGroups(moved,'work'),[null,'beta','alpha','gamma']);
  const keys=moved.sections.filter(s=>s.categoryId==='work').map(s=>s.sortKey);
  assert.equal(new Set(keys).size,3);
  assert.deepEqual(moved.tasks,data.tasks);
  assert.ok(createSection(moved,'work','append').sortKey>keys.sort().at(-1)!);
});

test('category tombstone preserves every row, cascades to descendants, and protects Inbox', () => {
  const data = snapshot([task('live', key(1), 'alpha'), task('done', key(2), 'beta', { completedAt: now }), task('already-trash', key(3), null, { deletedAt: '2026-01-01T00:00:00.000Z' }), task('inbox-task', key(1), null, { categoryId: 'inbox' })]);
  const changes = tombstone(data, 'categories', 'work');
  const changed = apply(data, changes);
  assert.equal(changed.tasks.length, data.tasks.length);
  assert.equal(changed.sections.length, data.sections.length);
  assert.equal(visibleTasks(changed, 'category:work').length, 0);
  assert.equal(visibleTasks(changed, 'trash').length, 3);
  assert.equal(changed.tasks.find(item => item.id === 'already-trash')!.deletedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(changed.tasks.find(item => item.id === 'inbox-task')!.deletedAt, null);
  assert.deepEqual(tombstone(data, 'categories', 'inbox'), []);
});

test('restore preserves current content, restores to Inbox when parent was trashed, and clears incompatible section', () => {
  const stale = task('a', key(1), 'alpha', { deletedAt: now, title: 'stale' });
  const data = snapshot([{ ...stale, title: 'newer server title', notes: 'retained' }]);
  const trashed = apply(data, tombstone(data, 'categories', 'work'));
  const restored = apply(trashed, restoreTask(trashed, stale)).tasks[0];
  assert.equal(restored.categoryId, 'inbox');
  assert.equal(restored.sectionId, null);
  assert.equal(restored.title, 'newer server title');
  assert.equal(restored.notes, 'retained');
  assert.equal(restored.deletedAt, null);
  const invalid = snapshot([stale]);
  invalid.sections[0].categoryId = 'inbox';
  assert.equal((restoreTask(invalid, stale)[0].value as Task).sectionId, null);
});

test('search supports notes and completion, filters trash, and excludes missing or mismatched parents', () => {
  const data = snapshot([
    task('memo', key(1), null, { notes: 'Bayesian 연구', completedAt: now }),
    task('trashed-match', key(2), null, { notes: 'Bayesian', deletedAt: now }),
    task('trashed-other', key(3), null, { deletedAt: now }),
    task('bad-category', key(4), null, { categoryId: 'missing', notes: 'Bayesian' }),
    task('bad-section', key(5), 'alpha', { categoryId: 'inbox', notes: 'Bayesian' }),
  ]);
  assert.deepEqual(visibleTasks(data, 'today', '2026-09-11', '2026-09-11', 'bayesian').map(item => item.id), ['memo']);
  assert.deepEqual(visibleTasks(data, 'trash', '2026-09-11', '2026-09-11', 'bayesian').map(item => item.id), ['trashed-match', 'bad-category', 'bad-section']);
});

test('parent-only remote tombstones keep active children recoverable in Trash', () => {
  const data = snapshot([
    task('deleted-category-child', key(1)),
    task('deleted-section-child', key(2), 'alpha', { categoryId: 'inbox' }),
    task('missing-category-child', key(3), null, { categoryId: 'missing' }),
    task('missing-section-child', key(4), 'missing', { categoryId: 'inbox' }),
    task('still-live', key(5), null, { categoryId: 'inbox' }),
  ]);
  data.categories.find(item => item.id === 'work')!.deletedAt = now;
  data.sections[0] = { ...data.sections[0], categoryId: 'inbox', deletedAt: now };
  const trash = visibleTasks(data, 'trash');
  assert.deepEqual(trash.map(item => item.id), ['deleted-category-child', 'deleted-section-child', 'missing-category-child', 'missing-section-child']);
  assert.equal(trash.every(item => item.deletedAt === null), true);
  assert.deepEqual(visibleTasks(data, 'inbox').map(item => item.id), ['still-live']);
  assert.equal(visibleTasks(data, 'category:work').length, 0);
  for (const item of trash) {
    const restored = apply(data, restoreTask(data, item));
    assert.equal(visibleTasks(restored, 'trash').some(current => current.id === item.id), false);
    assert.equal(visibleTasks(restored, 'inbox').some(current => current.id === item.id), true);
  }
});

test('new categories and sections append after a previous group was trashed', () => {
  const data = snapshot();
  data.categories.push({ ...category('old', '0000000002'), deletedAt: now }, category('last', '0000000003'));
  const createdCategory = createCategory(data, '  next  ');
  assert.equal(createdCategory.name, 'next');
  assert.ok(createdCategory.sortKey > '0000000003');
  data.sections[1].deletedAt = now;
  const createdSection = createSection(data, 'work', 'last section');
  assert.ok(createdSection.sortKey > data.sections[2].sortKey);
  assert.equal(active([...data.sections, createdSection]).at(-1)!.id, createdSection.id);
});

const withoutOrder=(item:Task)=>{const {sortKey,updatedAt,...rest}=item;return rest;};
function assertOnlyOrderingChanged(before:Snapshot,after:Snapshot,allowedIds:string[]){
  assert.deepEqual(after.categories,before.categories);
  assert.deepEqual(after.sections,before.sections);
  assert.equal(after.tasks.length,before.tasks.length);
  for(const original of before.tasks){
    const changed=after.tasks.find(t=>t.id===original.id)!;
    assert.deepEqual(withoutOrder(changed),withoutOrder(original),original.id);
    if(!allowedIds.includes(original.id))assert.deepEqual(changed,original,original.id);
  }
}

test('Today orders overdue tasks by their exact dates before allowing moves within one date',()=>{
  const today='2026-09-11';
  const data=snapshot([
    task('recent-a',key(10),'alpha',{scheduledDate:'2026-09-10'}),
    task('old-b',key(900),'beta',{scheduledDate:'2026-09-08'}),
    task('current',key(1),null,{scheduledDate:today}),
    task('old-a',key(800),null,{categoryId:'inbox',scheduledDate:'2026-09-08'}),
    task('recent-b',key(20),'beta',{scheduledDate:'2026-09-10'}),
    task('future',key(1),null,{scheduledDate:'2026-09-12'}),
  ]);
  const visible=(data:Snapshot)=>visibleTasks(data,'today',today).map(t=>t.id);
  assert.deepEqual(visible(data),['old-a','old-b','recent-a','recent-b','current']);
  const moved=apply(data,moveTaskInView(data,'old-b',-1,'today',today));
  assert.deepEqual(visible(moved),['old-b','old-a','recent-a','recent-b','current']);
  assertOnlyOrderingChanged(data,moved,['old-a','old-b']);
  assert.deepEqual(moveTaskInView(data,'old-b',1,'today',today),[]);
  assert.deepEqual(moveTaskInView(data,'recent-a',-1,'today',today),[]);
  assert.deepEqual(moveTaskInView(data,'current',-1,'today',today),[]);
  assert.deepEqual(moveTaskInView(data,'future',1,'today',today),[]);
});

test('global Today movement preserves category and section memberships across both directions',()=>{
  const today='2026-09-11',data=snapshot([
    task('a',key(100),'alpha',{scheduledDate:today}),
    task('b',key(200),null,{categoryId:'inbox',scheduledDate:today}),
    task('c',key(300),'beta',{scheduledDate:today}),
    task('hidden',key(150),'alpha'),
    task('done',key(250),'alpha',{scheduledDate:today,completedAt:now}),
  ]);
  const visible=(data:Snapshot)=>visibleTasks(data,'today',today).map(t=>t.id);
  const down=apply(data,moveTaskInView(data,'a',1,'today',today));
  assert.deepEqual(visible(down),['b','a','c']);
  assertOnlyOrderingChanged(data,down,['a','b','c']);
  const back=apply(down,moveTaskInView(down,'a',-1,'today',today));
  assert.deepEqual(visible(back),['a','b','c']);
  assertOnlyOrderingChanged(data,back,['a','b','c']);
});

test('Upcoming and D-Day moves stop at exact date boundaries including overdue D-Day groups',()=>{
  const today='2026-09-11';
  for(const view of ['upcoming','dday'] as const){
    const dateField=view==='upcoming'?'scheduledDate':'deadlineDate';
    const firstDate=view==='upcoming'?'2026-09-12':'2026-09-08';
    const data=snapshot([
      task('a',key(100),'alpha',{[dateField]:firstDate,ddayEnabled:true}),
      task('b',key(200),null,{categoryId:'inbox',[dateField]:firstDate,ddayEnabled:true}),
      task('c',key(1),'beta',{[dateField]:'2026-09-15',ddayEnabled:true}),
      task('d',key(2),'beta',{[dateField]:'2026-09-15',ddayEnabled:true}),
      task('hidden',key(1),null,{[dateField]:firstDate,completedAt:now,ddayEnabled:true}),
    ]);
    assert.deepEqual(moveTaskInView(data,'b',1,view,today),[],view);
    assert.deepEqual(moveTaskInView(data,'c',-1,view,today),[],view);
    const moved=apply(data,moveTaskInView(data,'b',-1,view,today));
    assert.deepEqual(visibleTasks(moved,view,today).map(t=>t.id),['b','a','c','d'],view);
    assertOnlyOrderingChanged(data,moved,['a','b']);
  }
});

test('calendar reordering preserves scheduled and deadline-only groups on the selected day',()=>{
  const day='2026-09-15',data=snapshot([
    task('scheduled-a',key(500),'alpha',{scheduledDate:day}),
    task('scheduled-b',key(600),null,{categoryId:'inbox',scheduledDate:day,deadlineDate:day}),
    task('deadline-a',key(1),'beta',{scheduledDate:'2026-09-12',deadlineDate:day}),
    task('deadline-b',key(2),'alpha',{deadlineDate:day,ddayEnabled:true}),
    task('hidden',key(1),'alpha',{scheduledDate:'2026-09-16'}),
  ]);
  const visible=(data:Snapshot)=>visibleTasks(data,'calendar','2026-09-11',day).map(t=>t.id);
  assert.deepEqual(visible(data),['scheduled-a','scheduled-b','deadline-a','deadline-b']);
  assert.deepEqual(moveTaskInView(data,'scheduled-b',1,'calendar','2026-09-11',day),[]);
  assert.deepEqual(moveTaskInView(data,'deadline-a',-1,'calendar','2026-09-11',day),[]);
  const scheduled=apply(data,moveTaskInView(data,'scheduled-b',-1,'calendar','2026-09-11',day));
  assert.deepEqual(visible(scheduled),['scheduled-b','scheduled-a','deadline-a','deadline-b']);
  assertOnlyOrderingChanged(data,scheduled,['scheduled-a','scheduled-b']);
  const deadlines=apply(data,moveTaskInView(data,'deadline-a',1,'calendar','2026-09-11',day));
  assert.deepEqual(visible(deadlines),['scheduled-a','scheduled-b','deadline-b','deadline-a']);
  assertOnlyOrderingChanged(data,deadlines,['deadline-a','deadline-b']);
});

test('ordinary search reorders active matches past visible completed neighbors across dates',()=>{
  const today='2026-09-11',data=snapshot([
    task('a',key(100),'alpha',{title:'needle a',scheduledDate:'2026-09-15'}),
    task('b',key(200),null,{categoryId:'inbox',title:'needle b',completedAt:now}),
    task('c',key(300),'beta',{title:'needle c',scheduledDate:'2026-09-01'}),
    task('hidden',key(150),'alpha',{scheduledDate:today}),
    task('trash',key(250),null,{title:'needle trash',deletedAt:now}),
  ]);
  for(const view of ['today','upcoming','calendar','completed','category:work','inbox'] as View[]){
    const moved=apply(data,moveTaskInView(data,'a',1,view,today,today,'needle'));
    assert.deepEqual(visibleTasks(moved,view,today,today,'needle').map(t=>t.id),['b','a','c'],view);
    assertOnlyOrderingChanged(data,moved,['a','b','c']);
    assert.deepEqual(moveTaskInView(data,'hidden',1,view,today,today,'needle'),[],view);
  }
});

test('strike mode retains completed tasks only when they match the original view filters and positions',()=>{
  const today='2026-09-11';
  for(const view of ['category:work','inbox','today','upcoming','calendar','dday'] as const){
    const categoryId=view==='inbox'?'inbox':'work',day=view==='upcoming'?'2026-09-12':today;
    const matching={categoryId,scheduledDate:day,deadlineDate:day,ddayEnabled:true};
    const outside:Partial<Task>=view==='category:work'?{categoryId:'inbox'}:view==='inbox'?{categoryId:'work'}:
      view==='today'?{scheduledDate:'2026-09-12',deadlineDate:'2026-09-12'}:view==='upcoming'?{scheduledDate:today}:
      view==='calendar'?{scheduledDate:'2026-09-12',deadlineDate:'2026-09-12'}:{ddayEnabled:false};
    const data=snapshot([
      task('a',key(100),null,matching),
      task('b',key(200),null,matching),
      task('c',key(300),null,matching),
      task('outside',key(1),null,{...matching,...outside,completedAt:now}),
    ]);
    const before=visibleTasks(data,view,today,today).map(t=>t.id);
    data.tasks.find(t=>t.id==='b')!.completedAt=now;
    assert.deepEqual(visibleTasks(data,view,today,today).map(t=>t.id),['a','c'],view);
    assert.deepEqual(visibleTasks(data,view,today,today,'','hide').map(t=>t.id),['a','c'],view);
    assert.deepEqual(visibleTasks(data,view,today,today,'','strike').map(t=>t.id),view==='category:work'?['b','a','c']:before,view);
  }
});

test('strike mode still excludes tombstones and invalid parents while completed and trash views remain unchanged',()=>{
  const data=snapshot([
    task('live',key(1),null),task('done',key(2),'alpha',{completedAt:now}),
    task('deleted',key(3),null,{completedAt:now,deletedAt:now}),
    task('missing-category',key(4),null,{completedAt:now,categoryId:'missing'}),
    task('missing-section',key(5),'missing',{completedAt:now}),
    task('wrong-parent',key(6),'alpha',{completedAt:now,categoryId:'inbox'}),
    task('dead-section',key(7),'empty',{completedAt:now}),
  ]);
  data.sections.find(s=>s.id==='empty')!.deletedAt=now;
  assert.deepEqual(visibleTasks(data,'category:work','2026-09-11','2026-09-11','','strike').map(t=>t.id),['live','done']);
  for(const view of ['completed','trash'] as const){
    assert.deepEqual(visibleTasks(data,view,'2026-09-11','2026-09-11','','strike'),visibleTasks(data,view));
  }
  data.categories.find(c=>c.id==='work')!.deletedAt=now;
  assert.deepEqual(visibleTasks(data,'category:work','2026-09-11','2026-09-11','','strike'),[]);
});

test('global search includes completed results in both modes while D-Day search follows completion display',()=>{
  const today='2026-09-11',data=snapshot([
    task('live',key(100),null,{title:'needle live',deadlineDate:today,ddayEnabled:true}),
    task('done',key(200),null,{title:'needle done',completedAt:now,deadlineDate:today,ddayEnabled:true}),
    task('other',key(300),null,{title:'needle other',completedAt:now}),
  ]);
  for(const display of ['hide','strike'] as const){
    assert.deepEqual(visibleTasks(data,'today',today,today,'needle',display).map(t=>t.id),['live','done','other']);
  }
  assert.deepEqual(visibleTasks(data,'dday',today,today,'needle','hide').map(t=>t.id),['live']);
  assert.deepEqual(visibleTasks(data,'dday',today,today,'needle','strike').map(t=>t.id),['live','done']);
});

test('category automatic sorting prevents manual reordering across section boundaries',()=>{
  const data=snapshot([task('a',key(100),'alpha'),task('done',key(200),'alpha',{completedAt:now}),task('other',key(100),'beta')]);
  const moved=apply(data,moveTaskInView(data,'a',1,'category:work','2026-09-11','2026-09-11','','strike'));
  assert.equal(moved.tasks.find(t=>t.id==='a')!.sectionId,'alpha');
  assert.deepEqual(visibleTasks(moved,'category:work','2026-09-11','2026-09-11','','strike').map(t=>t.id),['done','a','other']);
  assertOnlyOrderingChanged(data,moved,['a','done']);
  const next=apply(moved,moveTaskInView(moved,'a',1,'category:work','2026-09-11','2026-09-11','','strike'));
  assert.deepEqual(next,data);
  assert.deepEqual(moveTaskInView(data,'done',-1,'category:work','2026-09-11','2026-09-11','','strike'),[]);
  assert.deepEqual(moveTask(data,'done',-1,true),[]);
  assert.equal((moveTask(data,'a',1)[0].value as Task).sectionId,'empty');
});

test('moving upward into a section in strike mode appends after completed rows without changing them',()=>{
  const data=snapshot([task('a',key(100),'empty'),task('done',key(200),'alpha',{completedAt:now})]);
  const moved=apply(data,moveTask(data,'a',-1,true));
  const item=moved.tasks.find(t=>t.id==='a')!;
  assert.equal(item.sectionId,'alpha');
  assert.ok(item.sortKey>data.tasks.find(t=>t.id==='done')!.sortKey);
  assert.deepEqual(moved.tasks.find(t=>t.id==='done'),data.tasks.find(t=>t.id==='done'));
});

test('global strike movement moves active tasks one visible step past completed neighbors and preserves date boundaries',()=>{
  const today='2026-09-11';
  for(const view of ['today','upcoming','calendar','dday'] as const){
    const day=view==='upcoming'?'2026-09-12':today;
    const data=snapshot([
      task('a',key(100),'alpha',{scheduledDate:day,deadlineDate:day,ddayEnabled:true}),
      task('done',key(200),null,{categoryId:'inbox',scheduledDate:day,deadlineDate:day,ddayEnabled:true,completedAt:now}),
      task('c',key(300),'beta',{scheduledDate:day,deadlineDate:day,ddayEnabled:true}),
      task('other-date',key(1),null,{scheduledDate:'2026-09-20',deadlineDate:'2026-09-20',ddayEnabled:true,completedAt:now}),
    ]);
    const moved=apply(data,moveTaskInView(data,'a',1,view,today,today,'','strike'));
    assert.deepEqual(visibleTasks(moved,view,today,today,'','strike').filter(t=>t.scheduledDate===day).map(t=>t.id),['done','a','c'],view);
    assertOnlyOrderingChanged(data,moved,['a','done','c']);
    assert.deepEqual(moveTaskInView(data,'done',-1,view,today,today,'','strike'),[],view);
    assert.deepEqual(moveTaskInView(data,'c',1,view,today,today,'','strike'),[],view);
  }
});

test('strike rebalancing preserves completion and metadata when completed neighbors have tied keys',()=>{
  const today='2026-09-11',data=snapshot([
    task('a',key(1),'alpha',{scheduledDate:today}),
    task('b',key(1),'alpha',{scheduledDate:today,completedAt:now,notes:'retained'}),
    task('c',key(1),'alpha',{scheduledDate:today}),
    task('unseen',key(1),'beta',{scheduledDate:'2026-09-12',completedAt:now}),
  ]);
  for(const view of ['today','category:work'] as const){
    const moved=apply(data,moveTaskInView(data,'a',1,view,today,today,'','strike'));
    assert.deepEqual(visibleTasks(moved,view,today,today,'','strike').filter(t=>t.sectionId==='alpha').map(t=>t.id),['b','a','c']);
    assertOnlyOrderingChanged(data,moved,['a','b','c']);
  }
});

test('completed rows can only be direct move targets in the completed view',()=>{
  const today='2026-09-11',data=snapshot([
    task('a',key(100),null,{completedAt:now,notes:'needle'}),
    task('b',key(200),null,{completedAt:now,notes:'needle'}),
  ]);
  for(const display of ['hide','strike'] as const){
    assert.deepEqual(moveTaskInView(data,'a',1,'today',today,today,'needle',display),[]);
    const moved=apply(data,moveTaskInView(data,'a',1,'completed',today,today,'',display));
    assert.deepEqual(visibleTasks(moved,'completed').map(t=>t.id),['b','a']);
  }
});

test('D-Day search keeps exact deadline boundaries and never reorders nonmatching tasks',()=>{
  const today='2026-09-11',data=snapshot([
    task('a',key(100),'alpha',{title:'needle a',deadlineDate:'2026-09-10',ddayEnabled:true}),
    task('hidden',key(150),'alpha',{deadlineDate:'2026-09-10',ddayEnabled:true}),
    task('b',key(200),null,{categoryId:'inbox',title:'needle b',deadlineDate:'2026-09-10',ddayEnabled:true}),
    task('c',key(1),'beta',{title:'needle c',deadlineDate:today,ddayEnabled:true}),
  ]);
  assert.deepEqual(moveTaskInView(data,'b',1,'dday',today,today,'needle'),[]);
  assert.deepEqual(moveTaskInView(data,'c',-1,'dday',today,today,'needle'),[]);
  const moved=apply(data,moveTaskInView(data,'a',1,'dday',today,today,'needle'));
  assert.deepEqual(visibleTasks(moved,'dday',today,today,'needle').map(t=>t.id),['b','a','c']);
  assertOnlyOrderingChanged(data,moved,['a','b']);
});

test('completed view permits flat ordering without altering completion or active tasks',()=>{
  const data=snapshot([
    task('a',key(100),'alpha',{completedAt:now,scheduledDate:'2026-01-01'}),
    task('b',key(200),null,{categoryId:'inbox',completedAt:'2026-09-10T00:00:00.000Z'}),
    task('active',key(150),'alpha'),
    task('trashed',key(50),'beta',{completedAt:now,deletedAt:now}),
  ]);
  const moved=apply(data,moveTaskInView(data,'a',1,'completed','2026-09-11'));
  assert.deepEqual(visibleTasks(moved,'completed').map(t=>t.id),['b','a']);
  assertOnlyOrderingChanged(data,moved,['a','b']);
  assert.deepEqual(moveTaskInView(data,'active',1,'completed'),[]);
  assert.deepEqual(moveTaskInView(data,'trashed',1,'trash'),[]);
  assert.deepEqual(moveTaskInView(data,'trashed',1,'trash','2026-09-11','2026-09-11','trashed'),[]);
  assert.deepEqual(moveTaskInView(data,'missing',1,'completed'),[]);
});

test('global movement repairs tied and exhausted intervals only inside its visible date group',()=>{
  const today='2026-09-11';
  for(const keys of [[key(1),key(1),key(1)],[key(1),key(2),key(3)]]){
    const data=snapshot([
      task('a',keys[0],'alpha',{scheduledDate:today}),
      task('b',keys[1],null,{categoryId:'inbox',scheduledDate:today}),
      task('c',keys[2],'beta',{scheduledDate:today}),
      task('other-date',key(1),'alpha',{scheduledDate:'2026-09-10'}),
      task('hidden',key(1),'beta'),
    ]);
    const changes=moveTaskInView(data,'a',1,'today',today),moved=apply(data,changes);
    assert.equal(changes.length,3);
    assert.deepEqual(visibleTasks(moved,'today',today).map(t=>t.id),['other-date','b','a','c']);
    assertOnlyOrderingChanged(data,moved,['a','b','c']);
    const visible=moved.tasks.filter(t=>t.scheduledDate===today);
    assert.equal(new Set(visible.map(t=>t.sortKey)).size,3);
    assert.ok(visible.every(t=>/^\d{30}$/.test(t.sortKey)));
  }
});

test('category automatic ordering makes manual moves and invisible task IDs no-ops',()=>{
  const data=snapshot([task('a',key(100),'alpha'),task('b',key(100),'beta'),task('foreign',key(100),null,{categoryId:'inbox'})]);
  const moved=apply(data,moveTaskInView(data,'a',1,'category:work'));
  assert.deepEqual(moved,data);
  assert.deepEqual(moveTaskInView(data,'foreign',1,'category:work'),[]);
  assert.deepEqual(moveTaskInView(data,'a',1,'inbox'),[]);
  assert.deepEqual(moveTaskInView(data,'missing',1,'category:work'),[]);
  data.categories.find(c=>c.id==='work')!.deletedAt=now;
  assert.deepEqual(moveTaskInView(data,'a',1,'category:work'),[]);
});

test('category restore returns only matching cascades and preserves independently trashed descendants',()=>{
  const old='2026-01-01T00:00:00.000Z',data=snapshot([
    task('loose',key(1),null,{deletedAt:now}),
    task('cascade',key(2),'alpha',{deletedAt:now,completedAt:old,notes:'keep',scheduledDate:'2026-09-11',scheduledStartMinute:540,scheduledEndMinute:600}),
    task('old-task',key(3),'alpha',{deletedAt:old}),
    task('old-section-child',key(4),'empty',{deletedAt:now}),
    task('wrong-parent',key(5),'alpha',{deletedAt:now,categoryId:'inbox'}),
    task('missing-section',key(6),'missing',{deletedAt:now}),
    task('already-active',key(7),'beta'),
  ]);
  data.categories.find(c=>c.id==='work')!.deletedAt=now;
  data.sections.find(s=>s.id==='alpha')!.deletedAt=now;
  data.sections.find(s=>s.id==='empty')!.deletedAt=old;
  const before=structuredClone(data),changes=restoreGroup(data,'categories','work'),restored=apply(data,changes);
  assert.deepEqual(changes.map(c=>[c.entity,c.value.id]),[['categories','work'],['sections','alpha'],['tasks','loose'],['tasks','cascade']]);
  assert.equal(restored.categories.find(c=>c.id==='work')!.deletedAt,null);
  assert.equal(restored.sections.find(s=>s.id==='alpha')!.deletedAt,null);
  for(const original of before.tasks){
    const next=restored.tasks.find(t=>t.id===original.id)!;
    if(['loose','cascade'].includes(original.id))assert.deepEqual({...next,deletedAt:original.deletedAt,updatedAt:original.updatedAt},original);
    else assert.deepEqual(next,original);
  }
  assert.deepEqual(restored.sections.find(s=>s.id==='empty'),before.sections.find(s=>s.id==='empty'));
  assert.deepEqual(data,before);
});

test('section restore requires an active parent and restores only its own matching cascade',()=>{
  const old='2026-01-01T00:00:00.000Z',data=snapshot([
    task('cascade',key(1),'alpha',{deletedAt:now}),
    task('done',key(2),'alpha',{deletedAt:now,completedAt:old}),
    task('older',key(3),'alpha',{deletedAt:old}),
    task('other-section',key(4),'beta',{deletedAt:now}),
    task('wrong-category',key(5),'alpha',{deletedAt:now,categoryId:'inbox'}),
  ]);
  data.sections[0].deletedAt=now;
  const changes=restoreGroup(data,'sections','alpha'),restored=apply(data,changes);
  assert.deepEqual(changes.map(c=>c.value.id),['alpha','cascade','done']);
  assert.equal(restored.tasks.find(t=>t.id==='done')!.completedAt,old);
  assert.deepEqual(restored.tasks.find(t=>t.id==='older'),data.tasks.find(t=>t.id==='older'));
  data.categories.find(c=>c.id==='work')!.deletedAt=now;
  assert.deepEqual(restoreGroup(data,'sections','alpha'),[]);
  data.sections[0].categoryId='missing';
  assert.deepEqual(restoreGroup(data,'sections','alpha'),[]);
});

test('a newly cascaded category can be restored without changing child identity or original metadata',()=>{
  const data=snapshot([
    task('a',key(1),'alpha',{scheduledDate:'2026-09-11',deadlineDate:'2026-10-01',ddayEnabled:true}),
    task('b',key(2),'beta',{completedAt:now}),
  ]);
  const trashed=apply(data,tombstone(data,'categories','work'));
  const restored=apply(trashed,restoreGroup(trashed,'categories','work'));
  for(const entity of ['categories','sections','tasks'] as const){
    assert.deepEqual(restored[entity].map(row=>({...row,updatedAt:now})),data[entity].map(row=>({...row,updatedAt:now})));
  }
  assert.deepEqual(restoreGroup(restored,'categories','work'),[]);
  assert.deepEqual(restoreGroup(restored,'sections','alpha'),[]);
  assert.deepEqual(restoreGroup(restored,'categories','missing'),[]);
  assert.deepEqual(restoreGroup(restored,'sections','missing'),[]);
});

test('timetable includes the selected planned or deadline date and orders timed blocks before unplaced tasks',()=>{
  const today='2026-09-11',selected='2026-09-15',data=snapshot([
    task('unplaced-b',key(900),null,{scheduledDate:selected}),
    task('late',key(1),'alpha',{scheduledDate:selected,scheduledStartMinute:600,scheduledEndMinute:660}),
    task('early-b',key(20),'beta',{scheduledDate:selected,scheduledStartMinute:0,scheduledEndMinute:30}),
    task('early-a',key(10),null,{scheduledDate:selected,scheduledStartMinute:0,scheduledEndMinute:60}),
    task('unplaced-a',key(800),null,{scheduledDate:selected}),
    task('done',key(1),null,{scheduledDate:selected,scheduledStartMinute:300,scheduledEndMinute:360,completedAt:now}),
    task('deadline-only',key(1),null,{deadlineDate:selected}),
    task('other-date',key(1),null,{scheduledDate:today,scheduledStartMinute:0,scheduledEndMinute:60}),
    task('orphan',key(1),'missing',{scheduledDate:selected,scheduledStartMinute:0,scheduledEndMinute:60}),
  ]);
  assert.deepEqual(visibleTasks(data,'timetable',today,selected).map(t=>t.id),['early-a','early-b','late','deadline-only','unplaced-a','unplaced-b']);
  assert.deepEqual(visibleTasks(data,'timetable',today,selected,'','strike').map(t=>t.id),['early-a','early-b','done','late','deadline-only','unplaced-a','unplaced-b']);
  for(const id of ['early-a','late','unplaced-a','done'])assert.deepEqual(moveTaskInView(data,id,1,'timetable',today,selected,'','strike'),[]);
});

test('new task time fields default to null and retain explicit midnight or end-of-day values',()=>{
  const data=snapshot();
  const plain=newTask(data,{categoryId:'work',sectionId:null},'plain').task;
  assert.equal(plain.scheduledStartMinute,null);
  assert.equal(plain.scheduledEndMinute,null);
  const timed=newTask(data,{categoryId:'work',sectionId:null,scheduledDate:'2026-09-11',scheduledStartMinute:0,scheduledEndMinute:1440},'timed').task;
  assert.equal(timed.scheduledDate,'2026-09-11');
  assert.equal(timed.scheduledStartMinute,0);
  assert.equal(timed.scheduledEndMinute,1440);
});

 test('category sorts completed first, deadline ascending, undated last, then Korean and English names within sections',()=>{
 const data=snapshot([
 task('open-old',key(1),'alpha',{deadlineDate:'2026-01-01'}),
 task('done-none',key(2),'alpha',{completedAt:now}),
 task('done-z',key(3),'alpha',{completedAt:now,deadlineDate:'2026-09-23',title:'Zulu'}),
 task('done-a',key(4),'alpha',{completedAt:now,deadlineDate:'2026-09-23',title:'alpha'}),
 task('done-old',key(5),'alpha',{completedAt:now,deadlineDate:'2026-01-02'}),
 task('open-none',key(6),'alpha'),
 task('open-na',key(7),'alpha',{title:'나',deadlineDate:'2026-09-23'}),
 task('open-ga',key(8),'alpha',{title:'가',deadlineDate:'2026-09-23'}),
 task('beta-done',key(1),'beta',{completedAt:now,deadlineDate:'2020-01-01'})]);
 const before=structuredClone(data);
 assert.deepEqual(visibleTasks(data,'category:work',undefined,undefined,'','strike').map(t=>t.id),['done-old','done-a','done-z','done-none','open-old','open-ga','open-na','open-none','beta-done']);
 assert.deepEqual(data,before);
 assert.deepEqual(visibleTasks(data,'category:work').map(t=>t.id),['open-old','open-ga','open-na','open-none']);
 data.tasks.find(t=>t.id==='open-old')!.completedAt=now;
 assert.equal(visibleTasks(data,'category:work',undefined,undefined,'','strike')[0].id,'open-old');
 });
