import {PRIORITY_TAGS,type PriorityId} from './priorityTags';
import {taskTags} from './taskTagModel';
import {tagIdentity,uniqueTags} from './tagNames';
import {formatTaskNotes,parseTaskNotes} from './subtasks';
import {regularData} from './routines';
import {equalPriority,isPriorityValue,UNCLASSIFIED_PRIORITY,type PriorityValue} from './priorityValue';
import type {Snapshot,Task,Change} from './types';
export function availableTaggedTasks(data:Snapshot):Task[]{
 const regular=regularData(data),categories=new Set(regular.categories.filter(c=>!c.deletedAt).map(c=>c.id)),sections=new Map(regular.sections.filter(s=>!s.deletedAt).map(s=>[s.id,s.categoryId]));
 return regular.tasks.filter(t=>!t.deletedAt&&categories.has(t.categoryId)&&(!t.sectionId||sections.get(t.sectionId)===t.categoryId));
}
export function compareMatrixTasks(a:Task,b:Task):number {
 return (a.deadlineDate??'9999-12-31').localeCompare(b.deadlineDate??'9999-12-31')||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id);
}
export const matrixTasks=(data:Snapshot)=>availableTaggedTasks(data).filter(t=>!t.completedAt).sort(compareMatrixTasks);
export function taskPriorityValue(task:Pick<Task,'notes'>):PriorityValue {
 const parsed=parseTaskNotes(task.notes);if(parsed.priority)return {...parsed.priority};
 // Compatibility is intentionally read-only: opening the matrix never migrates notes.
 for(const tag of parsed.tags??[]){const legacy=PRIORITY_TAGS.find(q=>tagIdentity(q.tag)===tagIdentity(tag));if(legacy)return {important:legacy.important,urgent:legacy.urgent};}
 return {...UNCLASSIFIED_PRIORITY};
}
export function taskPriority(task:Pick<Task,'notes'>):PriorityId|null{
 const value=taskPriorityValue(task);if(value.important===null||value.urgent===null)return null;
 return PRIORITY_TAGS.find(q=>q.important===value.important&&q.urgent===value.urgent)!.id;
}
export class PriorityChangeError extends Error {
 constructor(readonly code:'PRIORITY_CONFLICT'|'TASK_UNAVAILABLE'|'INVALID_PRIORITY'){super(code);this.name='PriorityChangeError';}
}
export function setTaskPriority(data:Snapshot,id:string,value:PriorityValue,options:{expected?:PriorityValue;strict?:boolean}={}):Change[]{
 if(!isPriorityValue(value))throw new PriorityChangeError('INVALID_PRIORITY');
 const task=matrixTasks(data).find(t=>t.id===id);if(!task){if(options.strict)throw new PriorityChangeError('TASK_UNAVAILABLE');return [];}
 if(options.expected&&!equalPriority(taskPriorityValue(task),options.expected))throw new PriorityChangeError('PRIORITY_CONFLICT');
 const parsed=parseTaskNotes(task.notes),tags=(parsed.tags??[]).filter(t=>!PRIORITY_TAGS.some(q=>tagIdentity(q.tag)===tagIdentity(t)));
 const notes=formatTaskNotes({...parsed,priority:{...value},tags:uniqueTags(tags)});if(notes===task.notes)return [];
 return [{entity:'tasks',value:{...task,notes,updatedAt:new Date().toISOString()}}];
}
export function assignTaskPriority(data:Snapshot,id:string,target:PriorityId|null):Change[]{
 const quadrant=target===null?null:PRIORITY_TAGS.find(q=>q.id===target);if(target!==null&&!quadrant)throw new PriorityChangeError('INVALID_PRIORITY');
 return setTaskPriority(data,id,quadrant?{important:quadrant.important,urgent:quadrant.urgent}:{...UNCLASSIFIED_PRIORITY});
}
export function tagCatalog(data:Snapshot){
 const tasks=availableTaggedTasks(data),counts=new Map<string,number>();
 for(const task of tasks)for(const tag of uniqueTags(taskTags(task)))counts.set(tagIdentity(tag),(counts.get(tagIdentity(tag))??0)+1);
 const all=uniqueTags(tasks.flatMap(taskTags));
 return all.map(name=>({name,count:counts.get(tagIdentity(name))??0,priority:PRIORITY_TAGS.find(q=>tagIdentity(q.tag)===tagIdentity(name))??null})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true}));
}
