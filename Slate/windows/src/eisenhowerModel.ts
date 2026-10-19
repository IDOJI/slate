import {PRIORITY_TAGS,type PriorityId} from './priorityTags';
import {taskTags} from './taskTagModel';
import {tagIdentity,uniqueTags} from './tagNames';
import {formatTaskNotes,parseTaskNotes} from './subtasks';
import {regularData} from './routines';
import type {Snapshot,Task,Change} from './types';
export function availableTaggedTasks(data:Snapshot):Task[]{
 const regular=regularData(data),categories=new Set(regular.categories.filter(c=>!c.deletedAt).map(c=>c.id)),sections=new Map(regular.sections.filter(s=>!s.deletedAt).map(s=>[s.id,s.categoryId]));
 return regular.tasks.filter(t=>!t.deletedAt&&categories.has(t.categoryId)&&(!t.sectionId||sections.get(t.sectionId)===t.categoryId));
}
export const matrixTasks=(data:Snapshot)=>availableTaggedTasks(data).filter(t=>!t.completedAt);
export function taskPriority(task:Pick<Task,'notes'>):PriorityId|null{
 for(const tag of taskTags(task)){const q=PRIORITY_TAGS.find(q=>tagIdentity(q.tag)===tagIdentity(tag));if(q)return q.id;}return null;
}
export function assignTaskPriority(data:Snapshot,id:string,target:PriorityId|null):Change[]{
 const task=matrixTasks(data).find(t=>t.id===id);if(!task)return [];
 const quadrant=target===null?null:PRIORITY_TAGS.find(q=>q.id===target);if(target!==null&&!quadrant)return [];
 const parsed=parseTaskNotes(task.notes),tags=(parsed.tags??[]).filter(t=>!PRIORITY_TAGS.some(q=>tagIdentity(q.tag)===tagIdentity(t)));
 if(quadrant)tags.push(quadrant.tag);
 const notes=formatTaskNotes({...parsed,tags:uniqueTags(tags)});if(notes===task.notes)return [];
 return [{entity:'tasks',value:{...task,notes,updatedAt:new Date().toISOString()}}];
}
export function tagCatalog(data:Snapshot){
 const tasks=availableTaggedTasks(data),counts=new Map<string,number>();
 for(const task of tasks)for(const tag of uniqueTags(taskTags(task)))counts.set(tagIdentity(tag),(counts.get(tagIdentity(tag))??0)+1);
 const all=uniqueTags([...PRIORITY_TAGS.map(q=>q.tag),...tasks.flatMap(taskTags)]);
 return all.map(name=>({name,count:counts.get(tagIdentity(name))??0,priority:PRIORITY_TAGS.find(q=>tagIdentity(q.tag)===tagIdentity(name))??null})).sort((a,b)=>Number(!!b.priority)-Number(!!a.priority)||a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true}));
}
