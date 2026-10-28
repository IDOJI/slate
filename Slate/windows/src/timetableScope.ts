import {categoryFamilyKey} from './categoryFamilies';
import type {Category,Task} from './types';

export type TimetableScope='all'|'work'|'personal';
export const timetableScopeKey='slate.timetable.scope.v1';
export function readTimetableScope(storage:Pick<Storage,'getItem'>):TimetableScope{
 try{const value=storage.getItem(timetableScopeKey);return value==='work'||value==='personal'?value:'all';}catch{return 'all';}
}
export function scopedTimetableTasks(tasks:Task[],categories:Category[],scope:TimetableScope):Task[]{
 if(scope==='all')return tasks;
 const families=new Map(categories.filter(category=>!category.deletedAt).map(category=>[category.id,categoryFamilyKey(category.name)]));
 const allowed=scope==='work'?['업무','work']:['개인','personal'];
 return tasks.filter(task=>allowed.includes(families.get(task.categoryId)??''));
}
