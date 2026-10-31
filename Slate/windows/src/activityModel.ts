import {projectEvents,HISTORY_CATEGORY} from './projectHistory';
import type {Snapshot} from './types';

type State={id:string;name?:string;title?:string;projectLegacy?:boolean;projectColor?:string|null;projectColorMode?:string|null;categoryId?:string;sectionId?:string|null;completedAt?:string|null;deletedAt?:string|null;scheduledDate?:string|null;scheduledStartMinute?:number|null;scheduledEndMinute?:number|null;deadlineDate?:string|null;ddayEnabled?:boolean;subtasks?:{id:string;title:string;completed:boolean}[]};
type Place={areaId:string;areaName:string;listId:string|null;listName:string|null};
export type ActivityChange={entity:string;id:string;before:State|null;after:State;fields:string[];context:{before:Place|null;after:Place};exactNames:boolean};
export type ActivityRow={position:number;at:string;kind:'change'|'undo'|'redo';label:string;changes:ActivityChange[]};
export type ActivityPage={anchor:number;rows:ActivityRow[];nextBefore:number|null};
export type ActivityEvent={id:string;at:string;title:string;areaIds:string[];place:string;actions:string[];details:string[];kind:string;position:number;index:number;legacy:boolean;exactNames:boolean};
const internal=(id:string)=>[HISTORY_CATEGORY,'slate_routines_v1','slate_recovery_v1'].includes(id);
const place=(p:Place|null)=>p?[p.areaName,p.listName].filter(Boolean).join(' / '):'';
const minute=(n:number)=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
const schedule=(s:State|null)=>s?.scheduledDate?`${s.scheduledDate}${s.scheduledStartMinute!=null&&s.scheduledEndMinute!=null?' '+minute(s.scheduledStartMinute)+'–'+minute(s.scheduledEndMinute):''}`:'—';
const key=(id:string,action:string,at:string|null|undefined)=>`${id}:${action}:${at??''}`;

export async function loadActivity(call:(args:{anchor?:number;before?:number})=>Promise<ActivityPage>,cancelled=()=>false){
 const rows:ActivityRow[]=[];let anchor:number|undefined,before:number|undefined;
 do{
  if(cancelled())throw new Error('ACTIVITY_CANCELLED');
  const page=await call({...anchor!==undefined?{anchor}:{},...before!==undefined?{before}:{}});
  if(!Number.isSafeInteger(page.anchor)||page.anchor<0||anchor!==undefined&&anchor!==page.anchor||page.rows.some(row=>!Number.isSafeInteger(row.position)||row.position>page.anchor||before!==undefined&&row.position>=before))throw new Error('INVALID_ACTIVITY_PAGE');
  anchor=page.anchor;rows.push(...page.rows);
  if(page.nextBefore===null)return rows;
  if(!Number.isSafeInteger(page.nextBefore)||page.nextBefore<1||page.nextBefore>anchor||before!==undefined&&page.nextBefore>=before||!page.rows.length)throw new Error('INVALID_ACTIVITY_CURSOR');
  before=page.nextBefore;
 }while(true);
}
export function activityEvents(rows:ActivityRow[],data:Snapshot):ActivityEvent[]{
 const events:ActivityEvent[]=[],known=new Set<string>();
 for(const row of rows)row.changes.forEach((change,index)=>{
  const a=change.before,b=change.after,actions:string[]=[],details:string[]=[],from=change.context.before,to=change.context.after;
  if(internal(to.areaId))return;
  if(!a){actions.push(change.entity==='tasks'?'할 일 만들기':change.entity==='sections'?'목록 만들기':'영역 만들기');}
  else{
   if(a.deletedAt!==b.deletedAt)actions.push(b.deletedAt?'휴지통으로 이동':'휴지통에서 복원');
   if((a.projectColor??null)!==(b.projectColor??null)||(a.projectColorMode??(a.projectColor?'manual':null))!==(b.projectColorMode??(b.projectColor?'manual':null)))actions.push('프로젝트 색상 변경');
   if((a.projectLegacy??false)!==(b.projectLegacy??false))actions.push(b.projectLegacy?'프로젝트 레거시 전환':'프로젝트 복원');
   if((a.title??a.name)!==(b.title??b.name)){actions.push('이름 변경');details.push(`${a.title??a.name} → ${b.title??b.name}`);}
   if(a.categoryId!==b.categoryId||a.sectionId!==b.sectionId){actions.push('소속 변경');details.push(`${place(from)} → ${place(to)}`);}
   if(a.scheduledDate!==b.scheduledDate||a.scheduledStartMinute!==b.scheduledStartMinute||a.scheduledEndMinute!==b.scheduledEndMinute){actions.push('일정 변경');details.push(`${schedule(a)} → ${schedule(b)}`);}
   if(a.deadlineDate!==b.deadlineDate||a.ddayEnabled!==b.ddayEnabled){actions.push('마감 변경');details.push(`${a.deadlineDate??'—'} → ${b.deadlineDate??'—'}`);}
   if(change.fields.includes('notes')){
    const before=new Map((a.subtasks??[]).map(step=>[step.id,step]));let stepsChanged=false;
    for(const step of b.subtasks??[]){const old=before.get(step.id);if(!old||old.completed!==step.completed||old.title!==step.title){if(!old)actions.push('하위 할 일 추가');else{if(old.title!==step.title)actions.push('하위 할 일 수정');if(old.completed!==step.completed)actions.push(step.completed?'하위 할 일 완료':'하위 할 일 완료 취소');}details.push(step.title);stepsChanged=true;}}
    for(const step of a.subtasks??[])if(!(b.subtasks??[]).some(next=>next.id===step.id)){actions.push('하위 할 일 제거');details.push(step.title);stepsChanged=true;}
    if(!stepsChanged)actions.push('내용 변경');
   }
  }
  if(a&&(a.completedAt??null)!==(b.completedAt??null)){
   const action=b.completedAt?'completed':'reopened';actions.push(b.completedAt?'할 일 완료':'완료 취소');known.add(key(b.id,action,b.completedAt??a?.completedAt));
  }
  if(!actions.length&&change.fields.includes('sortKey')&&row.label.includes('순서'))actions.push('순서 변경');
  if(!actions.length)return;
  events.push({id:`local:${row.position}:${index}`,at:row.at,title:b.title??b.name??b.id,areaIds:[...new Set([from?.areaId,to.areaId].filter((id):id is string=>!!id))],place:place(to),actions:[...new Set(actions)],details,kind:row.kind,position:row.position,index,legacy:false,exactNames:change.exactNames});
 });
 const areas=new Set(data.categories.filter(c=>!internal(c.id)).map(c=>c.id));
 for(const areaId of areas)for(const {id,event} of projectEvents(data,areaId)){
  if(known.has(key(event.taskId,event.action,event.completionAt)))continue;
  events.push({id:`prior:${id}`,at:event.occurredAt,title:event.title,areaIds:[event.projectId],place:[event.projectName,event.sectionName].filter(Boolean).join(' / '),actions:[event.action==='completed'?'할 일 완료':'완료 취소'],details:[],kind:'change',position:0,index:0,legacy:true,exactNames:false});
 }
 return events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.position-b.position||a.index-b.index||a.id.localeCompare(b.id));
}
export function filterActivity(events:ActivityEvent[],filter:{area:string;query:string;from:string;to:string}){
 const query=filter.query.trim().toLocaleLowerCase();
 return events.filter(event=>{
  const d=new Date(event.at),day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return (filter.area==='all'||event.areaIds.includes(filter.area))&&(!filter.from||day>=filter.from)&&(!filter.to||day<=filter.to)&&(!query||[event.title,event.place,...event.details].join(' ').toLocaleLowerCase().includes(query));
 });
}
export function activityText(events:ActivityEvent[],translate:(s:string)=>string,formatTime:(at:string)=>string){
 const clean=(s:string)=>s.replace(/[\r\n\t\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,' ');
 return [translate('활동 기록'),translate('저장된 변경·완료 시각 순서이며, 실제 작업 시간은 아닙니다.'),translate('이 기기의 변경 이력과 기존 완료 기록을 포함합니다. 이전 기록의 영역·목록 이름은 현재 이름일 수 있습니다.'),'',...events.flatMap((event,index)=>[
  `${index+1}. ${formatTime(event.at)} [${clean(event.place)}] ${clean(event.title)} — ${event.kind!=='change'?translate(event.kind==='undo'?'실행 취소':'재실행')+' · ':''}${event.actions.map(translate).join(', ')}${event.legacy?' ['+translate('기존 완료 기록')+']':''}`,
  ...event.details.map(detail=>'   '+clean(detail))
 ])].join('\r\n');
}
