import {DEFAULT_TAGS} from './priorityTags';
import {parseTaskNotes} from './subtasks';
import {tagIdentity,uniqueTags} from './tagNames';
import type {Task} from './types';
export const taskTags=(task:Pick<Task,'notes'>)=>parseTaskNotes(task.notes).tags??[];
export const knownTaskTags=(tasks:Task[])=>uniqueTags([...DEFAULT_TAGS,...tasks.filter(task=>!task.deletedAt).flatMap(taskTags)]).sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base',numeric:true}));
export function matchesTagQuery(task:Pick<Task,'notes'>,query:string):boolean|null{
 const tokens=query.trim().split(/\s+/u);if(!tokens.length||!tokens.every(t=>/^#[^#\s]+$/u.test(t)))return null;
 const tags=new Set(taskTags(task).map(tagIdentity));return tokens.every(t=>tags.has(tagIdentity(t.slice(1))));
}
