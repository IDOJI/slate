import type {Change,Snapshot,Task} from './types';

/** Keep an explicit deadline; otherwise anchor the reference to the task's day. */
export function ddayTogglePatch(task:Pick<Task,'ddayEnabled'|'deadlineDate'|'scheduledDate'>,today:string):Partial<Task>{
  return {ddayEnabled:!task.ddayEnabled,...(!task.ddayEnabled&&!task.deadlineDate?{deadlineDate:task.scheduledDate??today}:{})};
}

/** D-Day membership changes still use the explicit removal confirmation. */
export function canUseTaskQuickActions(view:string):boolean{
  return !['dday','trash','recovery'].includes(view);
}

/** Completion changes task state without removing its D-Day date or membership. */
export function canCompleteTask(view:string):boolean{
  return !['trash','recovery'].includes(view);
}

export interface DdayRemovalPlan {before:Task;after:Task;changes:Change[]}

/** Resolve inside the mutation queue, keeping all current task fields and its date. */
export function planDdayRemoval(snapshot:Snapshot,id:string,updatedAt=new Date().toISOString()):DdayRemovalPlan|null{
  const before=snapshot.tasks.find(task=>task.id===id&&!task.deletedAt&&task.ddayEnabled);
  if(!before||!snapshot.categories.some(category=>category.id===before.categoryId&&!category.deletedAt)||
    (before.sectionId&&!snapshot.sections.some(section=>section.id===before.sectionId&&section.categoryId===before.categoryId&&!section.deletedAt)))return null;
  const after:Task={...before,ddayEnabled:false,updatedAt};
  return {before,after,changes:[{entity:'tasks',value:after}]};
}
