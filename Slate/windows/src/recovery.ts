import type {Change,Snapshot,Task} from './types';

export const RECOVERY_CATEGORY='slate_recovery_v1';
type State=Pick<Task,'deletedAt'|'completedAt'|'ddayEnabled'|'deadlineDate'>;
export interface RecoveryEvent {
  kind:'slate-recovery';version:1;taskId:string;title:string;
  reason:'deleted'|'dday'|'completed';occurredAt:string;restoredAt:string|null;
  categoryName:string;sectionName:string|null;before:State;after:State;
}
export interface RecoveryItem {id:string;event:RecoveryEvent;legacy:boolean}
const internal=(id:string)=>[RECOVERY_CATEGORY,'slate_history_v1','slate_routines_v1'].includes(id);
const state=(task:Task):State=>({deletedAt:task.deletedAt,completedAt:task.completedAt,ddayEnabled:task.ddayEnabled,deadlineDate:task.deadlineDate});
const validState=(s:any):s is State=>!!s&&typeof s.ddayEnabled==='boolean'&&['deletedAt','completedAt','deadlineDate'].every(k=>s[k]===null||typeof s[k]==='string')&&(!s.ddayEnabled||!!s.deadlineDate);
export function readRecovery(row:Task):RecoveryEvent|null{
  if(row.categoryId!==RECOVERY_CATEGORY||row.deletedAt)return null;
  try{const e=JSON.parse(row.notes);return e.kind==='slate-recovery'&&e.version===1&&typeof e.taskId==='string'&&typeof e.title==='string'&&['deleted','dday','completed'].includes(e.reason)&&typeof e.categoryName==='string'&&(e.sectionName===null||typeof e.sectionName==='string')&&typeof e.occurredAt==='string'&&Number.isFinite(Date.parse(e.occurredAt))&&(e.restoredAt===null||typeof e.restoredAt==='string')&&validState(e.before)&&validState(e.after)&&(e.reason==='deleted'?!e.before.deletedAt&&!!e.after.deletedAt:e.reason==='completed'?!e.before.completedAt&&!!e.after.completedAt:e.before.ddayEnabled&&!e.after.ddayEnabled)?e:null;}catch{return null;}
}
function removedStateMatches(task:Task,event:RecoveryEvent){
  if(event.reason==='deleted')return !!task.deletedAt&&task.deletedAt===event.after.deletedAt;
  if(task.deletedAt)return false;
  if(event.reason==='completed')return !!task.completedAt&&task.completedAt===event.after.completedAt;
  return !task.ddayEnabled&&(event.before.deadlineDate===event.after.deadlineDate?!!task.deadlineDate:task.deadlineDate===event.after.deadlineDate);
}
function restoredStateMatches(task:Task,event:RecoveryEvent){
  return event.reason==='deleted'?!task.deletedAt:event.reason==='completed'?!task.completedAt:task.ddayEnabled;
}
// Recovery records are ordinary hidden task rows: same SQLite transaction, outbox
// and RLS as existing project history. No second file, account or server schema.
export function withRecoveryHistory(data:Snapshot,changes:Change[]):Change[]{
  const tasks=new Map(data.tasks.map(t=>[t.id,t])),extra:Change[]=[],resolved=new Set<string>();
  for(const change of changes){
    if(change.entity!=='tasks')continue;const next=change.value as Task,old=tasks.get(next.id);tasks.set(next.id,next);
    if(!old||internal(old.categoryId)||internal(next.categoryId))continue;
    for(const row of data.tasks){const e=readRecovery(row);if(e&&!e.restoredAt&&e.taskId===next.id&&removedStateMatches(old,e)&&restoredStateMatches(next,e)&&!resolved.has(row.id)){
      extra.push({entity:'tasks',value:{...row,notes:JSON.stringify({...e,restoredAt:next.updatedAt}),updatedAt:next.updatedAt}});resolved.add(row.id);
    }}
    const reason=!old.deletedAt&&next.deletedAt?'deleted':!old.deletedAt&&!next.deletedAt&&old.ddayEnabled&&!next.ddayEnabled?'dday':!old.deletedAt&&!next.deletedAt&&!old.completedAt&&next.completedAt?'completed':null;
    if(!reason)continue;
    const event:RecoveryEvent={kind:'slate-recovery',version:1,taskId:old.id,title:old.title,reason,occurredAt:next.updatedAt,restoredAt:null,categoryName:data.categories.find(c=>c.id===old.categoryId)?.name??old.categoryId,sectionName:data.sections.find(s=>s.id===old.sectionId)?.name??null,before:state(old),after:state(next)};
    extra.push({entity:'tasks',value:{id:crypto.randomUUID(),categoryId:RECOVERY_CATEGORY,sectionId:null,title:old.title,notes:JSON.stringify(event),sortKey:String(Date.parse(event.occurredAt)).padStart(30,'0'),createdAt:event.occurredAt,updatedAt:event.occurredAt,deletedAt:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null}});
  }
  if(!extra.length)return changes;
  // An explicit restore already supplies the consumed record. Do not duplicate it.
  const ids=new Set(changes.map(c=>c.value.id)),records=extra.filter(c=>!ids.has(c.value.id));
  const store=data.categories.find(c=>c.id===RECOVERY_CATEGORY),at=extra[0].value.updatedAt;
  const category:Change[]=!store||store.deletedAt?[{entity:'categories',value:{id:RECOVERY_CATEGORY,name:'Slate 복구함 저장소',sortKey:'000000000000000000000000000003',createdAt:store?.createdAt??at,updatedAt:at,deletedAt:null}}]:[];
  return [...changes,...category,...records];
}
export function recoveryItems(data:Snapshot,query=''):RecoveryItem[]{
  const tasks=new Map(data.tasks.map(t=>[t.id,t]));
  const entries=data.tasks.flatMap(row=>{const event=readRecovery(row);return event&&!event.restoredAt?[{id:row.id,event,legacy:false}]:[];});
  const known=new Set(entries.filter(r=>r.event.reason==='deleted').map(r=>`${r.event.taskId}:${r.event.after.deletedAt}`));
  // Existing trash remains reachable, including deletions made before this feature.
  for(const t of data.tasks){if(internal(t.categoryId)||!t.deletedAt||known.has(`${t.id}:${t.deletedAt}`))continue;entries.push({id:`legacy:${t.id}`,legacy:true,event:{kind:'slate-recovery',version:1,taskId:t.id,title:t.title,reason:'deleted',occurredAt:t.deletedAt,restoredAt:null,categoryName:data.categories.find(c=>c.id===t.categoryId)?.name??t.categoryId,sectionName:data.sections.find(s=>s.id===t.sectionId)?.name??null,before:{...state(t),deletedAt:null},after:state(t)}});}
  return entries.filter(({event:e})=>{const task=tasks.get(e.taskId);return (!task||!restoredStateMatches(task,e))&&`${e.title}\n${e.categoryName}\n${e.sectionName??''}`.toLocaleLowerCase().includes(query.toLocaleLowerCase());}).sort((a,b)=>Date.parse(b.event.occurredAt)-Date.parse(a.event.occurredAt)||a.id.localeCompare(b.id));
}
export function planRecovery(data:Snapshot,item:RecoveryItem):Change[]{
  const record=item.legacy?null:data.tasks.find(t=>t.id===item.id),e=item.legacy?item.event:record&&readRecovery(record);
  if(!e||e.restoredAt||(item.legacy&&item.id!==`legacy:${e.taskId}`))throw new Error('이미 복원된 항목입니다.');
  const task=data.tasks.find(t=>t.id===e.taskId);
  if(task&&restoredStateMatches(task,e))throw new Error('이미 복원된 항목입니다.');
  if(!task||!removedStateMatches(task,e))throw new Error('이후 변경과 충돌해 자동 복원할 수 없습니다.');
  const now=new Date().toISOString(),changes:Change[]=[],category=data.categories.find(c=>c.id===task.categoryId),section=task.sectionId?data.sections.find(s=>s.id===task.sectionId):null;
  if(!category||(task.sectionId&&(!section||section.categoryId!==task.categoryId)))throw new Error('원래 위치를 찾을 수 없어 복원할 수 없습니다.');
  if(category.deletedAt)changes.push({entity:'categories',value:{...category,deletedAt:null,updatedAt:now}});
  if(section?.deletedAt)changes.push({entity:'sections',value:{...section,deletedAt:null,updatedAt:now}});
  const patch:Partial<Task>=e.reason==='deleted'?{deletedAt:null}:e.reason==='completed'?{completedAt:e.before.completedAt}:{ddayEnabled:e.before.ddayEnabled,...(e.before.deadlineDate!==e.after.deadlineDate?{deadlineDate:e.before.deadlineDate}:{})};
  changes.push({entity:'tasks',value:{...task,...patch,updatedAt:now}});
  if(record)changes.push({entity:'tasks',value:{...record,notes:JSON.stringify({...e,restoredAt:now}),updatedAt:now}});
  return changes;
}
