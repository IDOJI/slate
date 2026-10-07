import type {Task} from './types';

export function earliestTaskDate(task:Task):string|null {
  return [task.scheduledDate,task.deadlineDate].filter((date):date is string=>!!date).sort()[0]??null;
}
export function taskMatchesDay(task:Task,day:string,today:string):boolean {
  return task.scheduledDate===day||task.deadlineDate===day||(day===today&&!!earliestTaskDate(task)&&earliestTaskDate(task)!<today);
}
export function taskListDate(task:Task,day:string):string|null {
  return task.scheduledDate===day||task.deadlineDate===day?day:earliestTaskDate(task);
}
