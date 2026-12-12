import {sidebarCategories, type CategoryOrderMode} from './categoryOrder';
import {validDeadlineDate} from './ddayCalendarModel';
import {compare} from './domain';
import {timetableCandidates} from './timetable';
import type {Category, Section, Snapshot, Task} from './types';

export const progressKey = 'slate.progress.groups.v1';
// The schedule branch keeps dependency pairs in this device-only map.
// Reading just the links also works on hosts without the canvas editor.
export function readLinks(raw: string | null): [string, string][] {
  if (!raw) return [];
  const edges = JSON.parse(raw)?.edges;
  return Array.isArray(edges) ? edges.filter(pair => Array.isArray(pair) && pair.length === 2 &&
    pair.every(id => typeof id === 'string')) : [];
}

export const progressStartKey = 'slate.progress.start.v1';
export type Focus = {pinned: boolean; current: string | null};
export type Choices = Record<string, Focus>;
export type WorkGroup = {
  key: string;
  project: Category;
  section: Section | null;
  tasks: Task[];
  completed: number;
  nearest: Task | null;
  pinned: boolean;
};
export const workKey = (project: string, section: string | null) => JSON.stringify([project, section]);

export function readChoices(raw: string | null): Choices {
  if (!raw) return {};
  const rows = JSON.parse(raw);
  if (!rows || typeof rows !== 'object' || Array.isArray(rows) ||
      !Object.values(rows).every(row => row && typeof row === 'object' &&
        'pinned' in row && typeof row.pinned === 'boolean' &&
        'current' in row && (row.current === null || typeof row.current === 'string'))) {
    throw Error('Invalid progress preferences');
  }
  return rows;
}

// Tasks without a time block stay actionable. A future start is a hint, never a lock.
function rank(task: Task, today: string) {
  if (task.deadlineDate && task.deadlineDate <= today) return 0;
  if (task.scheduledDate) return task.scheduledDate <= today ? 1 : 3;
  return 2;
}

export function progressGroups(data: Snapshot, today: string, order: CategoryOrderMode, choices: Choices,
                               edges: readonly (readonly [string, string])[] = []) {
  const projects = sidebarCategories(data.categories, order).filter(p => !p.id.startsWith('slate_'));
  const inbox = data.categories.find(p => p.id === 'inbox' && !p.deletedAt);
  if (inbox) projects.push(inbox);
  const index = new Map(projects.map((p, i) => [p.id, i]));
  const sections = new Map(data.sections.map(s => [s.id, s]));
  const groups = new Map<string, WorkGroup>();
  const open = new Map<string, Task>();
  for (const task of timetableCandidates(data)) {
    const position = index.get(task.categoryId);
    if (position === undefined) continue;
    const key = workKey(task.categoryId, task.sectionId);
    let group = groups.get(key);
    if (!group) {
      group = {key, project: projects[position], section: task.sectionId ? sections.get(task.sectionId)! : null,
        tasks: [], completed: 0, nearest: null, pinned: choices[key]?.pinned ?? false};
      groups.set(key, group);
    }
    if (task.completedAt) { group.completed++; continue; }
    open.set(task.id, task);
    group.tasks.push(task);
    if (validDeadlineDate(task.deadlineDate) && (!group.nearest ||
        task.deadlineDate < group.nearest.deadlineDate! ||
        (task.deadlineDate === group.nearest.deadlineDate && compare(task, group.nearest) < 0))) group.nearest = task;
  }
  const blockers = new Map<string, Task[]>();
  for (const [from, to] of edges) {
    const prior = open.get(from);
    if (!prior || !open.has(to) || from === to) continue;
    const pending = blockers.get(to) ?? [];
    pending.push(prior);
    blockers.set(to, pending);
  }
  const rows = [...groups.values()].filter(group => group.tasks.length);
  for (const group of rows) {
    const current = choices[group.key]?.current;
    group.tasks.sort((a, b) => Number(b.id === current) - Number(a.id === current) ||
      Number(blockers.has(a.id)) - Number(blockers.has(b.id)) ||
      rank(a, today) - rank(b, today) ||
      (a.deadlineDate ?? '9999-12-31').localeCompare(b.deadlineDate ?? '9999-12-31') ||
      (a.scheduledDate ?? '').localeCompare(b.scheduledDate ?? '') || compare(a, b));
  }
  // Pins follow sidebar order. Surface today's work before the undated backlog on first use.
  const todayGroups = new Set(rows.filter(group => group.tasks.some(t =>
    t.scheduledDate === today || t.deadlineDate === today)).map(group => group.key));
  rows.sort((a, b) => Number(b.pinned) - Number(a.pinned) ||
    (!a.pinned ? Number(todayGroups.has(b.key)) - Number(todayGroups.has(a.key)) : 0) ||
    index.get(a.project.id)! - index.get(b.project.id)! ||
    (a.section && b.section ? compare(a.section, b.section) : Number(!a.section) - Number(!b.section)));
  return {rows, blockers, remaining: open.size};
}
