import type {Change,Snapshot,Task} from './types';
export const HISTORY_CATEGORY='slate_history_v1';
export function historyStoreChange(store:Snapshot['categories'][number]|undefined,at:string):Change[]{
 return !store||store.deletedAt?[{entity:'categories',value:{id:HISTORY_CATEGORY,name:'Slate 프로젝트 기록 저장소',sortKey:'000000000000000000000000000002',createdAt:store?.createdAt??at,updatedAt:at,deletedAt:null}}]:[];
}
export interface ProjectEvent {kind:'slate-project-event';version:1;taskId:string;projectId:string;projectName:string;sectionName:string|null;title:string;action:'completed'|'reopened';occurredAt:string;completionAt:string|null}
export function readProjectEvent(row:Task):ProjectEvent|null{
 if(row.categoryId!==HISTORY_CATEGORY||row.deletedAt)return null;
 try{const e=JSON.parse(row.notes);return e.kind==='slate-project-event'&&e.version===1&&typeof e.taskId==='string'&&typeof e.projectId==='string'&&typeof e.projectName==='string'&&typeof e.title==='string'&&(e.sectionName===null||typeof e.sectionName==='string')&&['completed','reopened'].includes(e.action)&&typeof e.occurredAt==='string'&&Number.isFinite(Date.parse(e.occurredAt))&&(e.completionAt===null||typeof e.completionAt==='string')?e:null;}catch{return null;}
}
// Append records in the same native transaction/outbox as the task change. Remote
// merges never pass here, so receiving an event cannot generate duplicate events.
export function withProjectHistory(data:Snapshot,changes:Change[]):Change[]{
 const tasks=new Map(data.tasks.map(t=>[t.id,t])),categories=new Map(data.categories.map(c=>[c.id,c])),sections=new Map(data.sections.map(s=>[s.id,s]));
 for(const c of changes){if(c.entity==='categories')categories.set(c.value.id,c.value as Snapshot['categories'][number]);if(c.entity==='sections')sections.set(c.value.id,c.value as Snapshot['sections'][number]);}
 const records:Change[]=[];
 for(const c of changes){
  if(c.entity!=='tasks')continue;const next=c.value as Task,old=tasks.get(next.id);tasks.set(next.id,next);
  if(next.categoryId===HISTORY_CATEGORY||next.categoryId==='slate_routines_v1'||next.deletedAt||old?.deletedAt||!!old?.completedAt===!!next.completedAt)continue;
  const source=next.completedAt?next:old!;const at=next.completedAt??next.updatedAt;
  const event:ProjectEvent={kind:'slate-project-event',version:1,taskId:next.id,projectId:source.categoryId,projectName:categories.get(source.categoryId)?.name??'프로젝트',sectionName:source.sectionId?sections.get(source.sectionId)?.name??null:null,title:source.title,action:next.completedAt?'completed':'reopened',occurredAt:at,completionAt:next.completedAt??old?.completedAt??null};
  records.push({entity:'tasks',value:{id:crypto.randomUUID(),categoryId:HISTORY_CATEGORY,sectionId:null,title:event.title,notes:JSON.stringify(event),sortKey:String(Date.parse(at)).padStart(30,'0'),createdAt:at,updatedAt:at,deletedAt:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null}});
 }
 if(!records.length)return changes;
 return [...changes,...historyStoreChange(categories.get(HISTORY_CATEGORY),records[0].value.createdAt),...records];
}
export function projectEvents(data:Snapshot,projectId:string){
 const events=data.tasks.flatMap(row=>{const event=readProjectEvent(row);return event&&event.projectId===projectId?[{id:row.id,event,legacy:false}]:[];});
 const known=new Set(data.tasks.flatMap(row=>{const e=readProjectEvent(row);return e?.action==='completed'?[`${e.taskId}:${e.completionAt}`]:[];}));
 for(const t of data.tasks){if(t.categoryId!==projectId||!t.completedAt||known.has(`${t.id}:${t.completedAt}`))continue;events.push({id:`legacy:${t.id}`,legacy:true,event:{kind:'slate-project-event',version:1,taskId:t.id,projectId,projectName:data.categories.find(c=>c.id===projectId)?.name??'프로젝트',sectionName:data.sections.find(s=>s.id===t.sectionId)?.name??null,title:t.title,action:'completed',occurredAt:t.completedAt,completionAt:t.completedAt}});}
 return events.sort((a,b)=>Date.parse(a.event.occurredAt)-Date.parse(b.event.occurredAt)||a.id.localeCompare(b.id));
}
