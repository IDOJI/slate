import assert from 'node:assert/strict';
import {test} from 'node:test';
import {previewStudyPlan, studyPlanChanges, studyPlanOverlaps, type StudySubject} from '../src/studyPlan';
import type {Category, Snapshot, Task} from '../src/types';

const today = '2026-12-28';
const now = '2026-12-28T00:00:00.000Z';
const project: Category = {id: 'project', name: 'Study', sortKey: 'b', createdAt: now, updatedAt: now, deletedAt: null};
const draft: StudySubject = {
  name: 'Math', categoryId: project.id, unit: '문제', first: '11', last: '20',
  startDate: today, examDate: '2027-01-05', weekdays: [1, 3], startTime: '19:00', duration: '60',
};
const preview = (subject: Partial<StudySubject> = {}) => previewStudyPlan([{...draft, ...subject}], today, [project]);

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
    {startTime: '23:30', duration: '31'}, {duration: '0'}, {categoryId: 'missing'},
  ]) assert('error' in preview(input), JSON.stringify(input));
  const result = previewStudyPlan([draft, {...draft, examDate: ''}], today, [project]);
  assert('error' in result);
  assert.equal(result.subject, 1);
});

test('multiple subjects are ordered by day and start time, with real overlaps surfaced', () => {
  for (const startTime of ['18:30', '18:00']) {
    const result = previewStudyPlan([draft, {...draft, name: 'History', startTime}], today, [project]);
    assert('sessions' in result);
    assert.equal(result.sessions.length, 6);
    assert.deepEqual(result.sessions.slice(0, 2).map(session => session.name), ['History', 'Math']);
    assert.equal(studyPlanOverlaps(result.sessions), startTime === '18:30');
  }
});

test('one batch creates regular tasks with stable IDs without losing existing data', () => {
  const result = preview();
  assert('sessions' in result);
  const original: Task = {
    id: 'existing', categoryId: project.id, sectionId: null, sortKey: 'legacy-order', title: 'Existing',
    notes: 'Keep this note', scheduledDate: null, scheduledStartMinute: null, scheduledEndMinute: null,
    deadlineDate: null, ddayEnabled: false, completedAt: null, createdAt: now, updatedAt: now, deletedAt: null,
  };
  const data: Snapshot = {categories: [project], tasks: [original], sections: []};
  const changes = studyPlanChanges(data, result.sessions, session => session.name);
  const tasks = changes.map(change => change.value as Task);
  assert.deepEqual(tasks.map(task => task.id), result.sessions.map(session => session.id));
  assert(tasks.every(task => task.categoryId === project.id && task.deadlineDate === null && !task.ddayEnabled && task.sortKey < original.sortKey));
  assert.equal(new Set(tasks.map(task => task.sortKey)).size, tasks.length);
  assert.deepEqual(studyPlanChanges({...data, tasks: [...tasks, original]}, result.sessions, () => 'Retry'), []);
  assert.throws(() => studyPlanChanges({...data, categories: [{...project, deletedAt: now}]}, result.sessions, () => ''), /프로젝트/);
});
