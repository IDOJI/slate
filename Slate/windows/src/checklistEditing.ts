import type {TaskNotes} from './subtasks';
export function insertChecklistItem(notes:TaskNotes,title:string,index:number,id:string):TaskNotes|null{
 const value=title.trim();if(!value||value.length>500||notes.subtasks.length>=100||notes.subtasks.some(item=>item.id===id))return null;
 const subtasks=[...notes.subtasks];subtasks.splice(Math.max(0,Math.min(subtasks.length,index)),0,{id,title:value,completed:false});return {...notes,subtasks};
}
export function moveChecklistItem(notes:TaskNotes,id:string,direction:-1|1):TaskNotes|null{
 const index=notes.subtasks.findIndex(item=>item.id===id),target=index+direction;if(index<0||target<0||target>=notes.subtasks.length)return null;
 const subtasks=[...notes.subtasks];[subtasks[index],subtasks[target]]=[subtasks[target],subtasks[index]];return {...notes,subtasks};
}
