import {sidebarCategories, type CategoryOrderMode} from './categoryOrder';
import {validDeadlineDate} from './ddayCalendarModel';
import {compare, dayDifference} from './domain';
import {timetableCandidates} from './timetable';
import type {Snapshot, Task} from './types';

type DatedTask = Task & {deadlineDate: string};

export function projectDeadlines(data: Snapshot, today: string, order: CategoryOrderMode, matchingProjects?: ReadonlySet<string>) {
  const remaining = new Map<string, {count: number; deadline: DatedTask | null}>();
  for (const task of timetableCandidates(data)) {
    if (task.completedAt) continue;
    const project = remaining.get(task.categoryId) ?? {count: 0, deadline: null};
    project.count += 1;
    if (validDeadlineDate(task.deadlineDate)) {
      const current = project.deadline;
      if (!current || task.deadlineDate > current.deadlineDate ||
          (task.deadlineDate === current.deadlineDate && compare(task, current) < 0)) {
        project.deadline = {...task, deadlineDate: task.deadlineDate};
      }
    }
    remaining.set(task.categoryId, project);
  }

  return sidebarCategories(data.categories, order).flatMap(category => {
    const project = remaining.get(category.id);
    if (!project || category.id.startsWith('slate_') || (matchingProjects && !matchingProjects.has(category.id))) return [];
    return [{
      category,
      remaining: project.count,
      deadline: project.deadline,
      days: project.deadline ? dayDifference(project.deadline.deadlineDate, today) : null,
    }];
  });
}

export function projectDeadlineAxis(days: number[]) {
  let first = 0;
  let last = 0;
  for (const day of days) {
    first = Math.min(first, day);
    last = Math.max(last, day);
  }
  const span = Math.max(1, last - first);
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, span / 6)));
  const step = ([1, 2, 5, 10].find(size => size * magnitude >= span / 6) ?? 10) * magnitude;
  const start = Math.floor(first / step) * step;
  const end = Math.ceil(Math.max(last, first === last ? 1 : 0) / step) * step;
  const ticks = Array.from({length: (end - start) / step + 1}, (_, index) => start + index * step);
  return {ticks, position: (day: number) => 5 + 90 * (day - start) / (end - start)};
}
