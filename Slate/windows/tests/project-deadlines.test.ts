import assert from 'node:assert/strict';
import test from 'node:test';
import {parseDdayDisplay} from '../src/ddayCalendarModel';
import {projectDeadlineAxis, projectDeadlines} from '../src/projectDeadlinesModel';
import type {Category, Snapshot, Task} from '../src/types';

const today = '2026-12-09';
const stamp = '2026-12-09T00:00:00.000Z';
const base = {sortKey: 'a', createdAt: stamp, updatedAt: stamp, deletedAt: null};
const category = (id: string, patch: Partial<Category> = {}): Category => ({...base, id, name: id, ...patch});
const task = (id: string, categoryId: string, deadlineDate: string | null, patch: Partial<Task> = {}): Task => ({
  ...base, id, categoryId, deadlineDate, title: id, sectionId: null, notes: '', scheduledDate: null,
  scheduledStartMinute: null, scheduledEndMinute: null, completedAt: null, ddayEnabled: false, ...patch,
});

test('active projects use their latest valid unfinished deadline, regardless of D-Day flags', () => {
  const data: Snapshot = {
    categories: [
      category('alpha'), category('beta'), category('charlie'), category('inbox'),
      category('archive', {sortKey: `~project-legacy-v1:${stamp}|a`}), category('trash', {deletedAt: stamp}),
    ],
    sections: [{...base, id: 'deleted-group', categoryId: 'alpha', name: 'Removed', deletedAt: stamp}],
    tasks: [
      task('early', 'alpha', '2026-12-01', {ddayEnabled: true}),
      task('latest', 'alpha', '2027-01-01', {sortKey: 'b'}),
      task('same-day', 'alpha', '2027-01-01', {sortKey: 'c'}),
      task('bad-date', 'alpha', '2027-02-30'),
      task('in-deleted-group', 'alpha', '2028-01-01', {sectionId: 'deleted-group'}),
      task('deleted', 'alpha', '2028-01-01', {deletedAt: stamp}),
      task('undated', 'beta', null),
      task('done', 'charlie', '2028-01-01', {completedAt: stamp}),
      task('inbox-task', 'inbox', today),
      task('archive-task', 'archive', today),
      task('deleted-project-task', 'trash', today),
    ],
  };
  const result = () => projectDeadlines(data, today, 'name')
    .map(project => [project.category.id, project.remaining, project.deadline?.id, project.days]);
  assert.deepEqual(result(), [['alpha', 4, 'latest', 23], ['beta', 1, undefined, null]]);
  data.tasks.find(item => item.id === 'latest')!.completedAt = stamp;
  assert.deepEqual(result(), [['alpha', 3, 'same-day', 23], ['beta', 1, undefined, null]]);
  assert.deepEqual(projectDeadlines(data, today, 'name', new Set(['beta'])).map(project => project.category.id), ['beta']);
});

test('one linear axis aligns equal dates and covers overdue, today and future deadlines', () => {
  for (const days of [[-17, 0, 23], [-40], [0], [1], [0, 4000]]) {
    const {ticks, position} = projectDeadlineAxis(days);
    assert(ticks.includes(0));
    assert(ticks.length <= 9);
    assert(days.every(day => position(day) >= 5 && position(day) <= 95));
    assert.deepEqual([...ticks].sort((a, b) => a - b), ticks);
    const step = position(1) - position(0);
    assert(step > 0);
    assert(Math.abs((position(0) - position(-1)) - step) < 1e-10);
  }
  assert.equal(parseDdayDisplay('projects'), 'projects');
});
