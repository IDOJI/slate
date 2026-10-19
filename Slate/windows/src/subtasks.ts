import {uniqueTags} from './tagNames';
import {isPriorityValue,type PriorityValue} from './priorityValue';
export interface Subtask {id:string;title:string;completed:boolean}
export interface TaskNotes {memo:string;subtasks:Subtask[];tags?:string[];priority?:PriorityValue}
const priorityMarker='\n\n<!-- slate-priority:v1 -->\n';
function withPriority(value:TaskNotes):TaskNotes {
 const at=value.memo.lastIndexOf(priorityMarker);if(at<0)return value;
 try{const priority:unknown=JSON.parse(value.memo.slice(at+priorityMarker.length));return isPriorityValue(priority)?{...value,memo:value.memo.slice(0,at),priority}:value;}catch{return value;}
}
const tagMarker='\n\n<!-- slate-tags:v1 -->\n';
function withTags(memo:string,subtasks:Subtask[]):TaskNotes{
 const at=memo.lastIndexOf(tagMarker);if(at<0)return {memo,subtasks};
 try{const tags:unknown=JSON.parse(memo.slice(at+tagMarker.length));if(!Array.isArray(tags)||!tags.every(t=>typeof t==='string'))return {memo,subtasks};const clean=uniqueTags(tags);if(clean.length!==tags.length||!clean.every((t,i)=>t===tags[i]))return {memo,subtasks};return {memo:memo.slice(0,at),subtasks,...(clean.length?{tags:clean}:{})};}catch{return {memo,subtasks};}
}
const marker='\n\n<!-- slate-subtasks:v1 -->\n';
// A versioned suffix in the existing notes field keeps older clients and sync lossless.
export function parseTaskNotes(raw:string):TaskNotes{
  const at=raw.lastIndexOf(marker);
  if(at<0)return withPriority(withTags(raw,[]));
  try{
    const items:unknown=JSON.parse(raw.slice(at+marker.length));
    if(!Array.isArray(items)||!items.every(x=>x&&typeof x.id==='string'&&typeof x.title==='string'&&typeof x.completed==='boolean')||new Set(items.map(x=>x.id)).size!==items.length)throw new Error('Invalid checklist');
    return withPriority(withTags(raw.slice(0,at),items));
  }catch{return {memo:raw,subtasks:[]};}
}
export function formatTaskNotes(value:TaskNotes):string{
  if(value.priority!==undefined&&!isPriorityValue(value.priority))throw new Error('INVALID_PRIORITY');
  const tags=uniqueTags(value.tags??[]);return value.memo+(value.priority!==undefined?priorityMarker+JSON.stringify(value.priority):'')+(tags.length?tagMarker+JSON.stringify(tags):'')+(value.subtasks.length?marker+JSON.stringify(value.subtasks):'');
}
