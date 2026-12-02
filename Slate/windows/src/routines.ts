import {compare,newTask} from './domain';
import {HISTORY_CATEGORY} from './projectHistory';
import type {Change,Snapshot,Task} from './types';
export const ROUTINE_CATEGORY='slate_routines_v1';
export interface Routine {kind:'slate-routine';version:1;frequency:'daily'|'weekly';weekdays:number[];steps:{id:string;title:string}[]}
export function regularData(data:Snapshot):Snapshot{const visible=(id:string)=>id!==ROUTINE_CATEGORY&&id!==HISTORY_CATEGORY&&id!=='slate_recovery_v1';return {categories:data.categories.filter(c=>visible(c.id)),sections:data.sections.filter(s=>visible(s.categoryId)),tasks:data.tasks.filter(t=>visible(t.categoryId))};}
export function readRoutine(task:Task):Routine|null{
 if(task.categoryId!==ROUTINE_CATEGORY)return null;
 try{const r=JSON.parse(task.notes);return r.kind==='slate-routine'&&r.version===1&&['daily','weekly'].includes(r.frequency)&&Array.isArray(r.weekdays)&&r.weekdays.every((n:unknown)=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<=6)&&Array.isArray(r.steps)&&r.steps.every((s:any)=>typeof s.id==='string'&&typeof s.title==='string')?r:null;}catch{return null;}
}
export const routineRows=(data:Snapshot)=>data.tasks.filter(t=>readRoutine(t)).sort(compare);
export const routineDue=(r:Routine,date:string)=>r.frequency==='daily'||r.weekdays.includes(new Date(`${date}T12:00:00`).getDay());
export function saveRoutine(data:Snapshot,id:string|null,title:string,frequency:Routine['frequency'],weekdays:number[],
 input:Routine['steps']|string,original?:Pick<Task,'notes'|'title'>):Change[]{
 const existing=id?data.tasks.find(task=>task.id===id):null;
 const previous=existing&&readRoutine(existing);
 if(id&&(!previous||existing?.deletedAt))throw new Error('루틴을 찾을 수 없습니다.');
 if(original&&(existing?.title!==original.title||existing.notes!==original.notes))throw new Error('루틴이 변경되었습니다. 다시 열어 확인해 주세요.');
 let steps:Routine['steps'];
 if(typeof input==='string'){
  const available=[...(previous?.steps??[])];
  steps=input.split('\n').map(line=>line.trim()).filter(Boolean).map(name=>{
   const index=available.findIndex(step=>step.title===name);
   return index<0?{id:crypto.randomUUID(),title:name}:available.splice(index,1)[0];
  });
 }else{
  steps=input.map(step=>({...step,title:step.title.trim()}));
 }
 if(!title.trim()||title.trim().length>200)throw new Error('루틴 이름은 1~200자로 입력해 주세요.');
 if(!steps.length||steps.length>50||steps.some(step=>!step.title||step.title.length>200)||new Set(steps.map(step=>step.id)).size!==steps.length){
  throw new Error('단계는 1~50개, 이름은 각 1~200자로 입력해 주세요.');
 }
 if(frequency==='weekly'&&!weekdays.length)throw new Error('반복할 요일을 선택해 주세요.');
 const now=new Date().toISOString(),changes:Change[]=[];
 if(!data.categories.some(c=>c.id===ROUTINE_CATEGORY))changes.push({entity:'categories',value:{id:ROUTINE_CATEGORY,name:'Slate 루틴 저장소',sortKey:'000000000000000000000000000001',createdAt:now,updatedAt:now,deletedAt:null}});
 const routine:Routine={kind:'slate-routine',version:1,frequency,weekdays:[...new Set(weekdays)].sort(),steps};
 const task=existing??newTask(data,{categoryId:ROUTINE_CATEGORY,sectionId:null},title).task;
 // Routine records use their creation time for order, without rebalancing daily records.
 changes.push({entity:'tasks',value:{...task,title:title.trim(),sortKey:existing?.sortKey??String(Date.now()).padStart(30,'0'),notes:JSON.stringify(routine),updatedAt:now}});return changes;
}
export const checkId=(routineId:string,stepId:string,date:string)=>`rc_${routineId}_${stepId}_${date}`;
export const stepDone=(data:Snapshot,routineId:string,stepId:string,date:string)=>!!data.tasks.find(t=>t.id===checkId(routineId,stepId,date)&&!t.deletedAt)?.completedAt;
export function toggleRoutineStep(data:Snapshot,routineId:string,stepId:string,date:string):Change[]{
 const row=data.tasks.find(t=>t.id===routineId&&!t.deletedAt),routine=row&&readRoutine(row),step=routine?.steps.find(s=>s.id===stepId);
 if(!row||!routine||!step||!routineDue(routine,date))return [];
 const id=checkId(routineId,stepId,date),existing=data.tasks.find(t=>t.id===id),now=new Date().toISOString();
 const task=existing??newTask(data,{categoryId:ROUTINE_CATEGORY,sectionId:null},step.title).task;
 return [{entity:'tasks',value:{...task,id,title:step.title,notes:JSON.stringify({kind:'slate-routine-check',version:1,routineId,stepId,date}),sortKey:existing?.sortKey??String(Date.now()).padStart(30,'0'),completedAt:existing?.completedAt?null:now,updatedAt:now,deletedAt:null}}];
}
