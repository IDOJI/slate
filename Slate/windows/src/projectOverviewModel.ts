import type {Task} from './types';
export function projectOverviewStats(tasks:Task[],today:string){
 const live=tasks.filter(task=>!task.deletedAt),completed=live.filter(task=>!!task.completedAt).length;
 return {total:live.length,completed,remaining:live.length-completed,overdue:live.filter(task=>!task.completedAt&&!!task.deadlineDate&&task.deadlineDate<today).length,percent:live.length?Math.round(completed/live.length*100):0};
}
