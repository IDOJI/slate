import {prependTasks} from './domain';
import {isLegacyProject,workspaceData} from './projectLifecycle';
import {HISTORY_CATEGORY,historyStoreChange} from './projectHistory';
import {regularData} from './routines';
import {timetableCandidates,validTimeRange} from './timetable';
import type {Category, Change, Section, Snapshot, Task} from './types';

const DAY_MS = 86_400_000;
// The native transaction accepts at most this many changes.
const MAX_CHANGES = 5_000;
export const STUDY_UNITS = ['쪽', '문제', '단원'] as const;
export type StudyUnit = typeof STUDY_UNITS[number];

export interface StudySubject {
  name: string;
  categoryId: string;
  sectionId: string | null;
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
  planId: string;
  examDate: string;
  categoryId: string;
  sectionId: string | null;
  name: string;
  unit: StudyUnit;
  first: number;
  last: number;
  date: string;
  start: number;
  end: number;
}

type StudyPreview = {sessions: StudySession[]} | {error: string; subject: number};
const batchLimitMessage = '한 번에 저장할 수 있는 항목 수를 초과했습니다. 과목을 나눠 저장해 주세요.';

function dayNumber(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1000-01-01') return NaN;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() / DAY_MS : NaN;
}

export function studyProjects(categories: Category[]): Category[] {
  return categories.filter(category => !category.deletedAt && !isLegacyProject(category));
}

export function studyGroups(sections: Section[], categoryId: string): Section[] {
  return sections.filter(section => !section.deletedAt && section.categoryId === categoryId);
}

export function previewStudyPlan(subjects: StudySubject[], today: string, categories: Category[], sections: Section[]): StudyPreview {
  const projects = new Set(studyProjects(categories).map(category => category.id));
  const groups = new Map(sections.filter(section => !section.deletedAt).map(section => [section.id, section.categoryId]));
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
    if (draft.sectionId && groups.get(draft.sectionId) !== draft.categoryId) return {error: '선택한 프로젝트에서 그룹을 찾을 수 없습니다.', subject};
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
    // Each subject adds an exam and a record linking its actual task IDs.
    if (sessions.length + count + (subject + 1) * 2 > MAX_CHANGES) return {error: batchLimitMessage, subject};
    const planId = crypto.randomUUID();
    const perDay = Math.floor(units / count);
    const extra = units % count;
    let next = first;
    for (let offset = 0, added = 0; added < count; offset++) {
      if (!weekdays.has(weekdayAt(offset))) continue;
      const length = perDay + Number(added < extra);
      const date = new Date((startDay + offset) * DAY_MS).toISOString().slice(0, 10);
      const finalUnit = next + (length - 1);
      sessions.push({id: crypto.randomUUID(), planId, examDate: draft.examDate, categoryId: draft.categoryId, sectionId: draft.sectionId, name, unit: draft.unit, first: next, last: finalUnit, date, start, end});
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

type StudyPlanLink = {kind: 'slate-study-plan'; version: 1; examId: string; sessionIds: string[]};
const studyRecordPrefix = 'slate_study_plan_';

export interface SavedStudyPlan {
  id: string;
  name: string;
  exam: Task | null;
  sessions: Task[];
}

export function sortStudyTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => (a.scheduledDate ?? '9999-99-99').localeCompare(b.scheduledDate ?? '9999-99-99')
    || (a.scheduledStartMinute ?? 1440) - (b.scheduledStartMinute ?? 1440) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

export function savedStudyPlans(stored: Snapshot, visible: Snapshot): SavedStudyPlan[] {
  const tasks = new Map(timetableCandidates(visible).map(task => [task.id, task]));
  const plans: SavedStudyPlan[] = [];
  for (const row of stored.tasks) {
    if (row.deletedAt || row.categoryId !== HISTORY_CATEGORY || !row.id.startsWith(studyRecordPrefix)) continue;
    try {
      const link: StudyPlanLink = JSON.parse(row.notes);
      if (link.kind !== 'slate-study-plan' || link.version !== 1 || typeof link.examId !== 'string'
        || row.id !== studyRecordPrefix + link.examId || !Array.isArray(link.sessionIds)) continue;
      const exam = tasks.get(link.examId) ?? null;
      const sessions = [...new Set(link.sessionIds)].flatMap(id => {
        const task = tasks.get(id);
        return task ? [task] : [];
      });
      if (exam || sessions.length) plans.push({id: row.id, name: row.title, exam, sessions: sortStudyTasks(sessions)});
    } catch {
      // Malformed legacy or synced records should never hide other plans.
    }
  }
  return plans.sort((a, b) => (a.exam?.deadlineDate ?? '9999-99-99').localeCompare(b.exam?.deadlineDate ?? '9999-99-99')
    || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function studyPlanChanges(stored: Snapshot, sessions: StudySession[], titles: {
  session: (session: StudySession) => string;
  exam: (name: string) => string;
}): Change[] {
  const data = workspaceData(regularData(stored));
  const projects = new Set(studyProjects(data.categories).map(category => category.id));
  const sections = new Map(data.sections.filter(section => !section.deletedAt).map(section => [section.id, section.categoryId]));
  const existing = new Set(stored.tasks.map(task => task.id));
  const plans = new Map<string, StudySession[]>();
  for (const session of sessions) {
    const plan = plans.get(session.planId) ?? [];
    plan.push(session);
    plans.set(session.planId, plan);
  }

  type Draft = Parameters<typeof prependTasks>[3][number];
  const destinations = new Map<string, {categoryId: string; sectionId: string | null; drafts: Draft[]}>();
  const records: Change[] = [];
  const now = new Date().toISOString();
  for (const [planId, plan] of plans) {
    const first = plan[0];
    const {categoryId, sectionId} = first;
    const recordId = studyRecordPrefix + planId;
    const pending = plan.filter(session => !existing.has(session.id));
    if (!pending.length && existing.has(planId) && existing.has(recordId)) continue;
    if (!projects.has(categoryId)) throw Error('프로젝트를 찾을 수 없습니다.');
    if (sectionId && sections.get(sectionId) !== categoryId) throw Error('선택한 프로젝트에서 그룹을 찾을 수 없습니다.');

    const key = categoryId + '/' + (sectionId ?? '');
    const destination = destinations.get(key) ?? {categoryId, sectionId, drafts: []};
    for (const session of pending) {
      destination.drafts.push({
        id: session.id, title: titles.session(session), scheduledDate: session.date,
        scheduledStartMinute: session.start, scheduledEndMinute: session.end,
      });
    }
    if (!existing.has(planId)) destination.drafts.push({
      id: planId, title: titles.exam(first.name), deadlineDate: first.examDate, ddayEnabled: true,
      scheduledDate: null, scheduledStartMinute: null, scheduledEndMinute: null,
    });
    destinations.set(key, destination);

    // Keep links outside the tasks' editable memo, and in the existing synced, hidden records store.
    if (!existing.has(recordId)) {
      const notes: StudyPlanLink = {kind: 'slate-study-plan', version: 1, examId: planId, sessionIds: plan.map(session => session.id)};
      records.push({entity: 'tasks', value: {
        id: recordId, title: first.name, notes: JSON.stringify(notes), categoryId: HISTORY_CATEGORY, sectionId: null,
        sortKey: String(Date.parse(now)).padStart(30, '0'), createdAt: now, updatedAt: now, deletedAt: null,
        scheduledDate: null, scheduledStartMinute: null, scheduledEndMinute: null,
        deadlineDate: null, ddayEnabled: false, completedAt: null,
      }});
    }
  }
  const changes = [...destinations.values()].flatMap(({categoryId, sectionId, drafts}) =>
    drafts.length ? prependTasks(data, categoryId, sectionId, drafts) : []);
  if (records.length) changes.push(...historyStoreChange(stored.categories.find(category => category.id === HISTORY_CATEGORY), now), ...records);
  if (changes.length > MAX_CHANGES) throw Error(batchLimitMessage);
  return changes;
}
