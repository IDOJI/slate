import type {TaskNotes} from './subtasks';
export function insertChecklistItem(notes:TaskNotes,title:string,index:number,id:string):TaskNotes|null{
 return insertChecklistItems(notes,[title],index,[id]);
}
/** Validate the whole paste before changing anything; never silently truncate a checklist. */
export function insertChecklistItems(notes:TaskNotes,titles:string[],index:number,ids:string[]):TaskNotes|null{
 const values=titles.map(title=>title.trim()),existing=new Set(notes.subtasks.map(item=>item.id));
 if(!values.length||values.length!==ids.length||values.some(value=>!value||value.length>500)||notes.subtasks.length+values.length>100||new Set(ids).size!==ids.length||ids.some(id=>!id||existing.has(id)))return null;
 const subtasks=[...notes.subtasks];subtasks.splice(Math.max(0,Math.min(subtasks.length,index)),0,...values.map((title,i)=>({id:ids[i],title,completed:false})));return {...notes,subtasks};
}
export function moveChecklistItem(notes:TaskNotes,id:string,direction:-1|1):TaskNotes|null{
 const index=notes.subtasks.findIndex(item=>item.id===id),target=index+direction;if(index<0||target<0||target>=notes.subtasks.length)return null;
 const subtasks=[...notes.subtasks];[subtasks[index],subtasks[target]]=[subtasks[target],subtasks[index]];return {...notes,subtasks};
}

/** Insert the selection at a boundary in the original list, retaining its displayed order. */
export function placeChecklistItems(notes:TaskNotes, ids:readonly string[], boundary:number):TaskNotes|null {
 const selected=new Set(ids);
 const moving=notes.subtasks.filter(item=>selected.has(item.id));
 if(!moving.length||moving.length!==selected.size||boundary<0||boundary>notes.subtasks.length)return null;
 const rest=notes.subtasks.filter(item=>!selected.has(item.id));
 const index=notes.subtasks.slice(0,boundary).filter(item=>!selected.has(item.id)).length;
 rest.splice(index,0,...moving);
 return rest.every((item,i)=>item===notes.subtasks[i])?null:{...notes,subtasks:rest};
}
