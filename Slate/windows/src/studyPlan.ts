import {prependTasks} from './domain';
import {isLegacyProject} from './projectLifecycle';
import {validTimeRange} from './timetable';
import type {Category, Change, Snapshot} from './types';

const DAY_MS = 86_400_000;
// The native transaction accepts at most this many changes.
const MAX_CHANGES = 5_000;
export const STUDY_UNITS = ['쪽', '문제', '단원'] as const;
export type StudyUnit = typeof STUDY_UNITS[number];

export interface StudySubject {
  name: string;
  categoryId: string;
  unit: StudyUnit;
  first: string;
  last: string;
  startDate: string;
  examDate: string;
  weekdays: number[];
  startTime: string;
  duration: string;
}

export interface StudySession {
  id: string;
  categoryId: string;
  name: string;
  unit: StudyUnit;
  first: number;
  last: number;
  date: string;
  start: number;
  end: number;
}

type StudyPreview = {sessions: StudySession[]} | {error: string; subject?: number};

function dayNumber(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1000-01-01') return NaN;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() / DAY_MS : NaN;
}

export function studyProjects(categories: Category[]): Category[] {
  return categories.filter(category => !category.deletedAt && !isLegacyProject(category));
}

export function previewStudyPlan(subjects: StudySubject[], today: string, categories: Category[]): StudyPreview {
  const projects = new Set(studyProjects(categories).map(category => category.id));
  const sessions: StudySession[] = [];
  for (const [subject, draft] of subjects.entries()) {
    const name = draft.name.trim();
    const first = Number(draft.first);
    const last = Number(draft.last);
    const startDay = dayNumber(draft.startDate);
    const examDay = dayNumber(draft.examDate);
    const span = examDay - startDay;
    const weekdays = new Set(draft.weekdays);
    const clock = /^(\d{2}):(\d{2})$/.exec(draft.startTime);
    const start = clock && Number(clock[2]) < 60 ? Number(clock[1]) * 60 + Number(clock[2]) : NaN;
    const end = start + Number(draft.duration);

    if (!name) return {error: '과목 이름을 입력하세요.', subject};
    if (!projects.has(draft.categoryId)) return {error: '프로젝트를 찾을 수 없습니다.', subject};
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first) {
      return {error: '공부 범위는 시작 번호부터 끝 번호까지 양의 정수로 입력하세요.', subject};
    }
    if (!(span > 0) || draft.startDate < today) {
      return {error: '시작일은 오늘 이후로, 시험일은 시작일보다 뒤로 지정하세요.', subject};
    }
    if (!weekdays.size) return {error: '공부할 요일을 하나 이상 선택하세요.', subject};
    if (!validTimeRange(start, end)) return {error: '시작 시각과 소요 시간을 자정 안으로 맞춰 주세요.', subject};

    const firstWeekday = new Date(startDay * DAY_MS).getUTCDay();
    const weekdayAt = (offset: number) => (firstWeekday + offset) % 7;
    // Count whole weeks first so distant exam dates do not have to be enumerated.
    let days = Math.floor(span / 7) * weekdays.size;
    for (let offset = 0; offset < span % 7; offset++) {
      if (weekdays.has(weekdayAt(offset))) days++;
    }
    if (!days) return {error: '시험 전까지 선택한 공부 요일이 없습니다.', subject};

    const units = last - first + 1;
    const count = Math.min(days, units);
    if (sessions.length + count > MAX_CHANGES) return {error: '한 번에 추가할 수 있는 시간 블록은 최대 5,000개입니다.', subject};
    const perDay = Math.floor(units / count);
    const extra = units % count;
    let next = first;
    for (let offset = 0, added = 0; added < count; offset++) {
      if (!weekdays.has(weekdayAt(offset))) continue;
      const length = perDay + Number(added < extra);
      const date = new Date((startDay + offset) * DAY_MS).toISOString().slice(0, 10);
      const finalUnit = next + (length - 1);
      sessions.push({id: crypto.randomUUID(), categoryId: draft.categoryId, name, unit: draft.unit, first: next, last: finalUnit, date, start, end});
      next = finalUnit + 1;
      added++;
    }
  }
  sessions.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  return {sessions};
}

export function studyPlanOverlaps(sessions: StudySession[]): boolean {
  return sessions.some((session, index) => {
    const next = sessions[index + 1];
    return !!next && session.date === next.date && session.end > next.start;
  });
}

export function studyPlanChanges(data: Snapshot, sessions: StudySession[], title: (session: StudySession) => string): Change[] {
  const projects = new Set(studyProjects(data.categories).map(category => category.id));
  const existing = new Set(data.tasks.map(task => task.id));
  const groups = new Map<string, StudySession[]>();
  // A retry of the same preview reuses its IDs, including after a lost response.
  for (const session of sessions) {
    if (existing.has(session.id)) continue;
    if (!projects.has(session.categoryId)) throw Error('프로젝트를 찾을 수 없습니다.');
    const group = groups.get(session.categoryId) ?? [];
    group.push(session);
    groups.set(session.categoryId, group);
  }
  const changes = [...groups].flatMap(([categoryId, group]) => prependTasks(data, categoryId, group.map(session => ({
    id: session.id,
    title: title(session),
    scheduledDate: session.date,
    scheduledStartMinute: session.start,
    scheduledEndMinute: session.end,
  }))));
  if (changes.length > MAX_CHANGES) throw Error('한 번에 추가할 수 있는 시간 블록은 최대 5,000개입니다.');
  return changes;
}
