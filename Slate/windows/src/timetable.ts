import type {Change,CompletionDisplay, Snapshot, Task} from './types';
import {dateKey} from './domain';
import {earliestTaskDate,taskMatchesDay} from './taskDates';
import {isLegacyProject} from './projectLifecycle';

export const DAY_MINUTES = 1440;
export const SLOT_MINUTES = 15;
export const MINUTE_HEIGHT = 1.4;
export type TimeRange = {start: number; end: number};
export type TimedItem = TimeRange & {id: string};
export type PositionedItem<T extends TimedItem> = T & {column: number; columns: number};

export function validTimeRange(start: unknown, end: unknown): boolean {
  return Number.isInteger(start) && Number.isInteger(end) && Number(start) >= 0 && Number(start) < Number(end) && Number(end) <= DAY_MINUTES;
}
export function minuteLabel(minute: number): string {
  const safe = Math.min(DAY_MINUTES, Math.max(0, Math.round(minute)));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}
export function snapMinute(minute: number): number {
  return Math.min(DAY_MINUTES, Math.max(0, Math.round(minute / SLOT_MINUTES) * SLOT_MINUTES));
}
export function moveTimeRange(start: number, duration = 60): TimeRange {
  const length = Math.min(DAY_MINUTES, Math.max(1, Math.round(duration)));
  const next = Math.min(DAY_MINUTES - length, snapMinute(start));
  return {start: next, end: next + length};
}
export function createTimeRange(minute: number): TimeRange {
  const start = Math.min(DAY_MINUTES - 1, snapMinute(minute));
  return {start, end: Math.min(DAY_MINUTES, start + 30)};
}
export function resizeTimeRange(start: number, end: number, edge:'start'|'end'='end'): TimeRange {
  if(edge==='start')return {start:Math.min(Math.max(0,end-SLOT_MINUTES),snapMinute(start)),end};
  return {start, end: Math.min(DAY_MINUTES, Math.max(Math.min(DAY_MINUTES,start + SLOT_MINUTES), snapMinute(end)))};
}
export function tasksForTimeTable(tasks: Task[], date: string, display: CompletionDisplay = 'hide', today = dateKey()): {placed: Task[]; unplaced: Task[]} {
  const day = tasks.filter(task => !task.deletedAt && taskMatchesDay(task,date,today) && (display === 'strike' || !task.completedAt));
  const isPlaced = (task: Task) => task.scheduledDate === date && validTimeRange(task.scheduledStartMinute, task.scheduledEndMinute);
  return {
    placed: day.filter(isPlaced),
    unplaced: day.filter(task => !isPlaced(task)),
  };
}

/** Planning list: exact planned/deadline day, unfinished, and not placed on that day. */
export function tasksForUnplacedDay(tasks:Task[],date:string):Task[]{
  return tasks.filter(task=>!task.deletedAt&&!task.completedAt&&(task.scheduledDate===date||task.deadlineDate===date)&&!(task.scheduledDate===date&&validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute)));
}

export function tasksForCarryOver(tasks:Task[],today=dateKey()):Task[]{
  return tasks.filter(task=>!task.deletedAt&&!task.completedAt&&!!earliestTaskDate(task)&&earliestTaskDate(task)!<today&&!(task.scheduledDate===today&&validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute)))
    .sort((a,b)=>earliestTaskDate(a)!.localeCompare(earliestTaskDate(b)!)||(validTimeRange(a.scheduledStartMinute,a.scheduledEndMinute)?a.scheduledStartMinute!:DAY_MINUTES)-(validTimeRange(b.scheduledStartMinute,b.scheduledEndMinute)?b.scheduledStartMinute!:DAY_MINUTES)||a.title.localeCompare(b.title,'ko'));
}

/** Only an actual past placement supplies a time to reuse; future plans stay put. */
export function tasksForCarryOverPlacement(tasks:Task[],today=dateKey()):Task[]{
  return tasksForCarryOver(tasks,today).filter(task=>!!task.scheduledDate&&task.scheduledDate<today&&validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute));
}

/** Revalidate the clicked ID set against the latest snapshot, then write one batch. */
export function planCarryOverToToday(data:Snapshot,ids:readonly string[],today=dateKey(),updatedAt=new Date().toISOString()):Change[]{
  const selected=new Set(ids),activeProjects=new Set(data.categories.filter(category=>!category.deletedAt&&!isLegacyProject(category)).map(category=>category.id));
  const pool=timetableCandidates(data).filter(task=>selected.has(task.id)&&activeProjects.has(task.categoryId));
  return tasksForCarryOverPlacement(pool,today).map(task=>({entity:'tasks' as const,value:{...task,scheduledDate:today,updatedAt}}));
}

/** Supply the planner with all available tasks, before its independent day/backlog filters. */
export function timetableCandidates(data:Snapshot):Task[]{
  const categories=new Set(data.categories.filter(c=>!c.deletedAt).map(c=>c.id)),sections=new Map(data.sections.filter(s=>!s.deletedAt).map(s=>[s.id,s.categoryId]));
  return data.tasks.filter(task=>!task.deletedAt&&categories.has(task.categoryId)&&(!task.sectionId||sections.get(task.sectionId)===task.categoryId));
}

/** Interval partitioning per connected overlap group; touching endpoints do not overlap. */
export function positionOverlaps<T extends TimedItem>(items: T[]): PositionedItem<T>[] {
  const sorted = items.filter(item => validTimeRange(item.start, item.end)).slice().sort((a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id));
  const output: PositionedItem<T>[] = [];
  let cluster: T[] = [], clusterEnd = 0;
  const finish = () => {
    const ends: number[] = [], assigned: {item: T; column: number}[] = [];
    for (const item of cluster) {
      let column = ends.findIndex(end => end <= item.start);
      if (column < 0) column = ends.length;
      ends[column] = item.end;
      assigned.push({item, column});
    }
    for (const {item, column} of assigned) output.push({...item, column, columns: ends.length});
    cluster = [];
  };
  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) finish();
    cluster.push(item);
    clusterEnd = cluster.length === 1 ? item.end : Math.max(clusterEnd, item.end);
  }
  if (cluster.length) finish();
  return output;
}
