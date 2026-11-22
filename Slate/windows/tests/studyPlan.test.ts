import assert from 'node:assert/strict';
import {test} from 'node:test';
import {previewStudyPlan, savedStudyPlans, studyPlanChanges, studyPlanOverlaps, type StudySubject} from '../src/studyPlan';
import {HISTORY_CATEGORY} from '../src/projectHistory';
import {regularData} from '../src/routines';
import type {Category, Section, Snapshot, Task} from '../src/types';

const today = '2026-12-28';
const now = '2026-12-28T00:00:00.000Z';
const project: Category = {id: 'project', name: 'Study', sortKey: 'b', createdAt: now, updatedAt: now, deletedAt: null};
const group: Section = {id: 'group', categoryId: project.id, name: 'Group', sortKey: 'c', createdAt: now, updatedAt: now, deletedAt: null};
const other: Category = {...project, id: 'other', name: 'Other'};
const draft: StudySubject = {
  name: 'Math', categoryId: project.id, sectionId: group.id, unit: '문제', first: '11', last: '20',
  startDate: today, examDate: '2027-01-05', weekdays: [1, 3], startTime: '19:00', duration: '60',
};
const preview = (subject: Partial<StudySubject> = {}) => previewStudyPlan([{...draft, ...subject}], today, [project, other], [group]);

test('study scopes are inclusive and the selected days end before the exam', () => {
  const result = preview();
  assert('sessions' in result);
  assert.deepEqual(result.sessions.map(({date, first, last, start, end}) => [date, first, last, start, end]), [
    ['2026-12-28', 11, 14, 1140, 1200],
    ['2026-12-30', 15, 17, 1140, 1200],
    ['2027-01-04', 18, 20, 1140, 1200],
  ]);
  const examMonday = preview({examDate: '2027-01-04'});
  assert('sessions' in examMonday);
  assert.equal(examMonday.sessions.length, 2);
  const single = preview({last: '11'});
  assert('sessions' in single);
  assert.deepEqual(single.sessions.map(({date, first, last}) => [date, first, last]), [[today, 11, 11]]);
});

test('a leap day participates and no date overflows at midnight', () => {
  const result = preview({startDate: '2028-02-28', examDate: '2028-03-02', weekdays: [2], startTime: '23:45', duration: '15'});
  assert('sessions' in result);
  assert.deepEqual(result.sessions.map(({date, start, end}) => [date, start, end]), [['2028-02-29', 1425, 1440]]);
});

test('invalid subject inputs prevent preview of the entire plan', () => {
  for (const input of [
    {name: ' '}, {first: '21'}, {last: '1.5'}, {examDate: '2027-02-29'}, {examDate: today},
    {startDate: '2026-12-27'}, {examDate: '2026-12-29', weekdays: [3]}, {weekdays: []},
    {startTime: '23:30', duration: '31'}, {duration: '0'}, {categoryId: 'missing'}, {sectionId: 'missing'}, {categoryId: other.id},
  ]) assert('error' in preview(input), JSON.stringify(input));
  const result = previewStudyPlan([draft, {...draft, examDate: ''}], today, [project, other], [group]);
  assert('error' in result);
  assert.equal(result.subject, 1);
});

test('multiple subjects are ordered by day and start time, with real overlaps surfaced', () => {
  for (const startTime of ['18:30', '18:00']) {
    const result = previewStudyPlan([draft, {...draft, name: 'History', startTime}], today, [project, other], [group]);
    assert('sessions' in result);
    assert.equal(result.sessions.length, 6);
    assert.deepEqual(result.sessions.slice(0, 2).map(session => session.name), ['History', 'Math']);
    assert.equal(studyPlanOverlaps(result.sessions), startTime === '18:30');
  }
});

const titles = {session: (session: {name: string}) => session.name, exam: (name: string) => name + ' exam'};

const original: Task = {
  id: 'existing', categoryId: project.id, sectionId: group.id, sortKey: 'legacy-order', title: 'Existing',
  notes: 'Keep this note', scheduledDate: null, scheduledStartMinute: null, scheduledEndMinute: null,
  deadlineDate: null, ddayEnabled: false, completedAt: null, createdAt: now, updatedAt: now, deletedAt: null,
};
const data: Snapshot = {categories: [project, other], tasks: [original], sections: [group]};

test('one batch links the actual task IDs, section, and exam, and retries idempotently', () => {
  const result = previewStudyPlan([draft, {...draft, name: 'History', categoryId: other.id, sectionId: null}], today, data.categories, data.sections);
  assert('sessions' in result);
  const changes = studyPlanChanges(data, result.sessions, titles);
  const tasks = changes.filter(change => change.entity === 'tasks').map(change => change.value as Task);
  const stored: Snapshot = {categories: [...data.categories, changes.find(c => c.entity === 'categories')!.value as Category],
    sections: [group], tasks: [...tasks, original]};
  const normal = regularData(stored);
  assert.equal(stored.categories.at(-1)!.id, HISTORY_CATEGORY);
  const plans = savedStudyPlans(stored, normal);
  assert.equal(plans.length, 2);
  const math = plans.find(plan => plan.name === 'Math')!;
  assert.deepEqual(math.sessions.map(task => task.id), result.sessions.filter(session => session.name === 'Math').map(session => session.id));
  assert(math.sessions.every(task => task.categoryId === project.id && task.sectionId === group.id && task.deadlineDate === null && !task.ddayEnabled && task.sortKey < original.sortKey));
  assert.equal(new Set(math.sessions.map(task => task.sortKey)).size, math.sessions.length);
  assert.deepEqual([math.exam?.categoryId, math.exam?.sectionId, math.exam?.deadlineDate, math.exam?.ddayEnabled], [project.id, group.id, draft.examDate, true]);
  assert.equal(normal.tasks.filter(t => t.ddayEnabled).length, 2);
  assert.equal(normal.tasks.find(t => t.id === original.id), original);
  assert.deepEqual(studyPlanChanges(stored, result.sessions, titles), []);
});

test('save revalidates the group mapping after preview', () => {
  const result = preview();
  assert('sessions' in result);
  assert.throws(() => studyPlanChanges({...data, sections: [{...group, categoryId: other.id}]}, result.sessions, titles), /그룹/);
  assert.throws(() => studyPlanChanges({...data, sections: [{...group, deletedAt: now}]}, result.sessions, titles), /그룹/);
  assert.throws(() => studyPlanChanges({...data, categories: [{...project, deletedAt: now}]}, result.sessions, titles), /프로젝트/);
});

test('saved plans resolve current tasks across rescheduling, completion, moves and deletion', () => {
  const result = preview();
  assert('sessions' in result);
  const changes = studyPlanChanges(data, result.sessions, titles);
  const tasks = changes.filter(c => c.entity === 'tasks').map(c => c.value as Task);
  const editedId = result.sessions[0].id;
  const edited = {...tasks.find(task => task.id === editedId)!, title: 'Renamed session',
    scheduledDate: '2027-01-04', scheduledStartMinute: 1200, scheduledEndMinute: 1245,
    completedAt: now, notes: 'Editable notes', categoryId: other.id, sectionId: null};
  const hiddenId = result.sessions[1].id;
  const stored: Snapshot = {...data, tasks: tasks.map(task => task.id === editedId ? edited : task.id === hiddenId ? {...task, deletedAt: now} : task)};
  const [plan] = savedStudyPlans(stored, regularData(stored));
  assert.equal(plan.sessions.length, 2);
  assert.equal(plan.sessions[1], edited);
  const metadata = stored.tasks.find(task => task.categoryId === HISTORY_CATEGORY)!;
  const conflictCopy = {...metadata, id: metadata.id + '_copy'};
  assert.equal(savedStudyPlans({...stored, tasks: [...stored.tasks, conflictCopy]}, regularData(stored)).length, 1);
  const cleared = {...stored, tasks: stored.tasks.map(task => task.categoryId === HISTORY_CATEGORY ? task : {...task, deletedAt: now})};
  assert.deepEqual(savedStudyPlans(cleared, regularData(cleared)), []);
});
