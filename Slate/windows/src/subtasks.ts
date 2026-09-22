export interface Subtask {id:string;title:string;completed:boolean}
export interface TaskNotes {memo:string;subtasks:Subtask[]}
const marker='\n\n<!-- slate-subtasks:v1 -->\n';
// A versioned suffix in the existing notes field keeps older clients and sync lossless.
export function parseTaskNotes(raw:string):TaskNotes{
  const at=raw.lastIndexOf(marker);
  if(at<0)return {memo:raw,subtasks:[]};
  try{
    const items:unknown=JSON.parse(raw.slice(at+marker.length));
    if(!Array.isArray(items)||!items.every(x=>x&&typeof x.id==='string'&&typeof x.title==='string'&&typeof x.completed==='boolean')||new Set(items.map(x=>x.id)).size!==items.length)throw new Error('Invalid checklist');
    return {memo:raw.slice(0,at),subtasks:items};
  }catch{return {memo:raw,subtasks:[]};}
}
export function formatTaskNotes(value:TaskNotes):string{
  return value.memo+(value.subtasks.length?marker+JSON.stringify(value.subtasks):'');
}
