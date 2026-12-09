import {categoryFamilyKey} from './categoryFamilies';
import type {Category,Task} from './types';

export type TimetableScope='all'|'work'|'personal';
export const timetableScopeKey='slate.timetable.scope.v1';
export function readTimetableScope(storage:Pick<Storage,'getItem'>):TimetableScope{
 try{const value=storage.getItem(timetableScopeKey);return value==='work'||value==='personal'?value:'all';}catch{return 'all';}
}
export function scopedTimetableTasks(tasks:Task[],categories:Category[],scope:TimetableScope):Task[]{
 if(scope==='all')return tasks;
 const allowed=new Set(timetableScopeCategories(categories,scope).map(category=>category.id));
 return tasks.filter(task=>allowed.has(task.categoryId));
}
export function timetableScopeCategories(categories:Category[],scope:TimetableScope):Category[]{
 return categories.filter(category=>!category.deletedAt&&timetableCategoryVisible(category.name,scope));
}
export function timetableCategoryVisible(name:string,scope:TimetableScope):boolean{
 const work=['업무','work'].includes(categoryFamilyKey(name));
 return scope==='all'||(scope==='work'?work:!work);
}
export function timetableCreationCategory(categories:Category[],scope:TimetableScope):string{
 if(scope==='all')return 'inbox';
 if(scope==='personal')return categories.find(category=>!category.deletedAt&&['개인','personal'].includes(categoryFamilyKey(category.name)))?.id??'inbox';
 return timetableScopeCategories(categories,scope)[0]?.id??'inbox';
}
