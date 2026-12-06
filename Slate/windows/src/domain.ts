import {projectOrderKey,isLegacyProject} from './projectLifecycle';
import {matchesTagQuery} from './taskTagModel';
import type {Base, Category, Change, CompletionDisplay, Section, Snapshot, Task, View} from './types';
import {taskMatchesDay,taskListDate} from './taskDates';

// Finite decimal fractions encoded as a shared 30-digit integer interval.
// Midpoints touch one entity; an exhausted group is rebalanced transactionally.
const LIMIT=10n**30n;
export function between(left:string|null,right:string|null):string|null{
  const a=left?BigInt(left):0n,b=right?BigInt(right):LIMIT;
  if(b-a<=1n)return null;
  return ((a+b)/2n).toString().padStart(30,'0');
}
export function compare(a:Base,b:Base){return a.sortKey<b.sortKey?-1:a.sortKey>b.sortKey?1:a.id.localeCompare(b.id,'en');}
const categoryTitleOrder=new Intl.Collator('ko',{sensitivity:'base'});
export function compareCategoryTasks(a:Task,b:Task):number{
  const completed=Number(!!b.completedAt)-Number(!!a.completedAt);
  if(completed)return completed;
  const aDate=a.deadlineDate??'9999-99-99',bDate=b.deadlineDate??'9999-99-99';
  if(aDate!==bDate)return aDate<bDate?-1:1;
  return categoryTitleOrder.compare(a.title,b.title)||compare(a,b);
}
export const taskGroupKey=(t:Task)=>`${t.categoryId}::${t.sectionId??'none'}`;
export function isManualTaskGroup(data:Snapshot,task:Task){return !!data.manualTaskGroups?.includes(taskGroupKey(task));}
export const active=<T extends Base>(rows:T[])=>rows.filter(row=>!row.deletedAt).sort(compare);
export function dateKey(date=new Date()):string{return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
export function addDays(day:string,count:number){const [y,m,d]=day.split('-').map(Number);return dateKey(new Date(y,m-1,d+count,12));}
export function dayDifference(day:string,today=dateKey()){
  const parse=(key:string)=>{const [y,m,d]=key.split('-').map(Number);return Date.UTC(y,m-1,d);};
  return Math.round((parse(day)-parse(today))/86400000);
}
export function dDay(task:Task,today=dateKey()){if(!task.ddayEnabled||!task.deadlineDate||task.completedAt)return '';const n=dayDifference(task.deadlineDate,today);return n===0?'D-Day':n>0?`D-${n}`:`D+${-n}`;}
export function visibleTasks(data:Snapshot,view:View,today=dateKey(),calendarDay=today,query='',completionDisplay:CompletionDisplay='hide'):Task[]{
  if(view==='recovery'||(!query&&(view==='matrix'||view==='study')))return [];
  const liveCategories=new Set(active(data.categories).map(c=>c.id));
  const liveSections=new Map(active(data.sections).map(s=>[s.id,s.categoryId]));
  const matchesQuery=(task:Task)=>matchesTagQuery(task,query)??[task.title,task.notes,data.categories.find(c=>c.id===task.categoryId)?.name??'',data.sections.find(s=>s.id===task.sectionId)?.name??''].join('\n').toLocaleLowerCase().includes(query.toLocaleLowerCase());
  const sectionOrder=new Map(orderedGroups(data,view==='inbox'?'inbox':view.slice(9)).map((id,index)=>[id,index]));
  return data.tasks.filter(t=>{
    const availableParent=liveCategories.has(t.categoryId)&&(!t.sectionId||liveSections.get(t.sectionId)===t.categoryId);
    // Parent-first server pull can deliver a category/section tombstone before
    // its children. Keep those tasks reachable for restore in the trash view.
    if(view==='trash')return (!!t.deletedAt||!availableParent)&&(!query||matchesQuery(t));
    if(t.deletedAt||!availableParent)return false;
    if(view==='dday')return t.ddayEnabled&&!!t.deadlineDate&&(completionDisplay==='strike'||!t.completedAt)&&(!query||matchesQuery(t));
    if(query)return matchesQuery(t);
    if(view==='completed')return !!t.completedAt;
    if(t.completedAt&&completionDisplay!=='strike')return false;
    if(view==='map')return true;
    if(view==='today')return taskMatchesDay(t,today,today);
    if(view==='upcoming')return !!t.scheduledDate&&t.scheduledDate>today;
    if(view==='calendar')return t.scheduledDate===calendarDay||t.deadlineDate===calendarDay;
    if(view==='timetable')return taskMatchesDay(t,calendarDay,today);
    return t.categoryId===(view==='inbox'?'inbox':view.slice(9));
  }).sort((a,b)=>{
    if(view==='map'&&!query)return a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id);
    if(view==='dday'&&a.deadlineDate!==b.deadlineDate)return a.deadlineDate!<b.deadlineDate!?-1:1;
    // Keyboard navigation consumes this same array; its order must match the
    // visible section/date groups rather than interleaving unrelated sort keys.
    if(!query){
      if(view==='inbox'||view.startsWith('category:')){
        const group=(sectionOrder.get(a.sectionId)??0)-(sectionOrder.get(b.sectionId)??0);
        if(group)return group;
        if(view.startsWith('category:'))return isManualTaskGroup(data,a)?compare(a,b):compareCategoryTasks(a,b);
      }
      if(view==='today'&&taskListDate(a,today)!==taskListDate(b,today))return taskListDate(a,today)!<taskListDate(b,today)!?-1:1;
      if(view==='upcoming'&&a.scheduledDate!==b.scheduledDate)return a.scheduledDate!<b.scheduledDate!?-1:1;
      if(view==='calendar'){
        const group=Number(b.scheduledDate===calendarDay)-Number(a.scheduledDate===calendarDay);
        if(group)return group;
      }
      if(view==='timetable'&&a.scheduledStartMinute!==b.scheduledStartMinute){
        if(a.scheduledStartMinute===null)return 1;
        if(b.scheduledStartMinute===null)return -1;
        return a.scheduledStartMinute-b.scheduledStartMinute;
      }
    }
    return compare(a,b);
  });
}
export function orderedGroups(data:Snapshot,categoryId:string):(string|null)[]{return [null,...active(data.sections).filter(s=>s.categoryId===categoryId).map(s=>s.id)];}
function groupTasks(data:Snapshot,categoryId:string,sectionId:string|null,includeCompleted=false){return active(data.tasks).filter(t=>t.categoryId===categoryId&&t.sectionId===sectionId&&(includeCompleted||!t.completedAt));}
function allocate(rows:Task[],index:number,now:string):{key:string;changes:Change[]}{
  const key=between(rows[index-1]?.sortKey??null,rows[index]?.sortKey??null);
  if(key)return {key,changes:[]};
  const gap=LIMIT/BigInt(rows.length+2),changes:Change[]=[];
  // Reserve index as the new gap; persist all affected ordering in one transaction.
  rows.forEach((row,i)=>changes.push({entity:'tasks',value:{...row,sortKey:(gap*BigInt(i+(i>=index?2:1))).toString().padStart(30,'0'),updatedAt:now}}));
  return {key:(gap*BigInt(index+1)).toString().padStart(30,'0'),changes};
}
type NewTaskContext = {categoryId:string;sectionId:string|null;afterId?:string|null;scheduledDate?:string|null;scheduledStartMinute?:number|null;scheduledEndMinute?:number|null;deadlineDate?:string|null;ddayEnabled?:boolean};
function taskValue(context:NewTaskContext,title:string,sortKey:string,now:string,id:string=crypto.randomUUID()):Task{
  return {id,categoryId:context.categoryId,sectionId:context.sectionId,title:title.trim(),notes:'',sortKey,scheduledDate:context.scheduledDate??null,scheduledStartMinute:context.scheduledStartMinute??null,scheduledEndMinute:context.scheduledEndMinute??null,deadlineDate:context.deadlineDate??null,ddayEnabled:context.ddayEnabled??false,completedAt:null,createdAt:now,updatedAt:now,deletedAt:null};
}
export function newTask(data:Snapshot,context:NewTaskContext,title:string):{task:Task;changes:Change[]}{
  if(data.categories.some(row=>row.id===context.categoryId&&isLegacyProject(row)))throw Error('레거시 프로젝트는 복원한 뒤 수정할 수 있습니다.');
  const now=new Date().toISOString(),rows=groupTasks(data,context.categoryId,context.sectionId);
  const after=rows.findIndex(t=>t.id===context.afterId),index=after<0?0:after+1;
  const order=allocate(rows,index,now);
  const task=taskValue(context,title,order.key,now);
  return {task,changes:[...order.changes,{entity:'tasks',value:task}]};
}

/** Prepend an ordered batch, redistributing existing keys only if the gap is exhausted. */
export function prependTasks(data: Snapshot, categoryId: string, sectionId: string | null, drafts: (Pick<Task, 'id' | 'title' | 'scheduledDate' | 'scheduledStartMinute' | 'scheduledEndMinute'> & Partial<Pick<Task, 'deadlineDate' | 'ddayEnabled'>>)[]): Change[] {
  const rows = groupTasks(data, categoryId, sectionId, true);
  const firstKey = rows[0]?.sortKey;
  const upper = firstKey && /^\d{1,30}$/.test(firstKey) ? BigInt(firstKey) : LIMIT;
  const initialGap = upper / BigInt(drafts.length + 1);
  const sortKey = (value: bigint) => value.toString().padStart(30, '0');
  const rebalance = initialGap === 0n || !!firstKey && sortKey(initialGap * BigInt(drafts.length)) >= firstKey;
  const gap = rebalance ? LIMIT / BigInt(drafts.length + rows.length + 1) : initialGap;
  const keyAt = (position: number) => sortKey(gap * BigInt(position + 1));
  const now = new Date().toISOString();
  const changes: Change[] = drafts.map((draft, index) => ({
    entity: 'tasks',
    value: taskValue({...draft, categoryId, sectionId}, draft.title, keyAt(index), now, draft.id),
  }));
  if (rebalance) {
    rows.forEach((row, index) => changes.push({
      entity: 'tasks',
      value: {...row, updatedAt: now, sortKey: keyAt(drafts.length + index)},
    }));
  }
  return changes;
}
export function moveTask(data:Snapshot,id:string,direction:-1|1,includeCompleted=false):Change[]{
  const task=data.tasks.find(t=>t.id===id);if(!task||task.deletedAt||task.completedAt)return [];
  const rows=groupTasks(data,task.categoryId,task.sectionId,includeCompleted);
  const index=rows.findIndex(t=>t.id===id);
  let sectionId=task.sectionId,targetRows=rows.filter(t=>t.id!==id),targetIndex=index+direction;
  if(targetIndex<0||targetIndex>=rows.length){
    const groups=orderedGroups(data,task.categoryId),next=groups.indexOf(task.sectionId)+direction;
    if(next<0||next>=groups.length)return [];
    sectionId=groups[next];targetRows=groupTasks(data,task.categoryId,sectionId,includeCompleted);targetIndex=direction===1?0:targetRows.length;
  }
  const now=new Date().toISOString(),order=allocate(targetRows,targetIndex,now);
  return [...order.changes,{entity:'tasks',value:{...task,sectionId,sortKey:order.key,updatedAt:now}}];
}
function moveCategoryTask(data:Snapshot,task:Task,direction:-1|1,completionDisplay:CompletionDisplay):Change[]{
  const rows=groupTasks(data,task.categoryId,task.sectionId,true);
  if(!isManualTaskGroup(data,task))rows.sort(compareCategoryTasks);
  const visible=completionDisplay==='strike'?rows:rows.filter(row=>!row.completedAt);
  const index=visible.findIndex(row=>row.id===task.id),neighbor=visible[index+direction];
  if(index<0||!neighbor)return [];
  const from=rows.findIndex(row=>row.id===task.id),to=rows.findIndex(row=>row.id===neighbor.id);
  rows.splice(from,1);rows.splice(to,0,task);
  const now=new Date().toISOString(),gap=LIMIT/BigInt(rows.length+1);
  // Normalize the whole section on the first manual move. The old sort keys
  // may bear no relation to the automatic order displayed immediately before it.
  if(!isManualTaskGroup(data,task)||new Set(rows.map(row=>row.sortKey)).size!==rows.length){
    return rows.map((row,i)=>({entity:'tasks' as const,value:{...row,sortKey:(gap*BigInt(i+1)).toString().padStart(30,'0'),updatedAt:now}}));
  }
  return [
    {entity:'tasks',value:{...task,sortKey:neighbor.sortKey,updatedAt:now}},
    {entity:'tasks',value:{...neighbor,sortKey:task.sortKey,updatedAt:now}}
  ];
}
export function moveTaskInView(data:Snapshot,id:string,direction:-1|1,view:View,today=dateKey(),calendarDay=today,query='',completionDisplay:CompletionDisplay='hide'):Change[]{
  if(view==='trash'||view==='timetable')return [];
  const shown=visibleTasks(data,view,today,calendarDay,query,completionDisplay),task=shown.find(t=>t.id===id);
  if(!task||(task.completedAt&&view!=='completed'&&(!!query||!view.startsWith('category:'))))return [];
  if(!query&&view.startsWith('category:'))return moveCategoryTask(data,task,direction,completionDisplay);
  if(!query&&view==='inbox')return moveTask(data,id,direction,completionDisplay==='strike');
  const rows=shown.filter(candidate=>{
    // D-Day keeps date groups even while searching; all other searches are flat.
    if(view==='dday')return candidate.deadlineDate===task.deadlineDate;
    if(query)return true;
    if(view==='today')return taskListDate(candidate,today)===taskListDate(task,today);
    if(view==='upcoming')return candidate.scheduledDate===task.scheduledDate;
    if(view==='calendar')return (candidate.scheduledDate===calendarDay)===(task.scheduledDate===calendarDay);
    return true;
  });
  const index=rows.findIndex(t=>t.id===id),target=index+direction;
  if(target<0||target>=rows.length)return [];
  const now=new Date().toISOString(),order=allocate(rows.filter(t=>t.id!==id),target,now);
  // Global reordering changes shared ordering only. Category/section ownership,
  // dates and completion remain intact, including during a group rebalance.
  return [...order.changes,{entity:'tasks',value:{...task,sortKey:order.key,updatedAt:now}}];
}
export function moveTaskToCategory(data:Snapshot,id:string,categoryId:string):Change[]{
  const task=data.tasks.find(t=>t.id===id&&!t.deletedAt);
  if(!task||task.categoryId===categoryId||!data.categories.some(c=>c.id===categoryId&&!c.deletedAt))return [];
  const now=new Date().toISOString(),order=allocate(groupTasks(data,categoryId,null,true),0,now);
  return [...order.changes,{entity:'tasks',value:{...task,categoryId,sectionId:null,sortKey:order.key,updatedAt:now}}];
}
export function moveSection(data:Snapshot,id:string,direction:-1|1):Change[]{
  const section=data.sections.find(s=>s.id===id&&!s.deletedAt);
  if(!section||!data.categories.some(c=>c.id===section.categoryId&&!c.deletedAt))return [];
  const rows=active(data.sections).filter(s=>s.categoryId===section.categoryId),index=rows.findIndex(s=>s.id===id),next=index+direction;
  if(next<0||next>=rows.length)return [];
  const now=new Date().toISOString();
  // Swapping existing keys supports both legacy ordinal and interval keys.
  // In a tied group, reassign unique keys in the desired order atomically.
  if(new Set(rows.map(s=>s.sortKey)).size!==rows.length){
    [rows[index],rows[next]]=[rows[next],rows[index]];
    const gap=LIMIT/BigInt(rows.length+1);
    return rows.map((value,i)=>({entity:'sections',value:{...value,sortKey:(gap*BigInt(i+1)).toString().padStart(30,'0'),updatedAt:now}}));
  }
  return [
    {entity:'sections',value:{...section,sortKey:rows[next].sortKey,updatedAt:now}},
    {entity:'sections',value:{...rows[next],sortKey:section.sortKey,updatedAt:now}},
  ];
}
function appendGroupKey(rows:Base[]):string{
  // Counting live rows reuses an existing key after an earlier row is trashed.
  // Ordinal groups retain their maximum across tombstones, preserving append order.
  const keys=rows.map(row=>row.sortKey),numeric=keys.every(key=>/^\d+$/.test(key));
  if(!numeric)return `${keys.sort().at(-1)}0`;
  const max=keys.reduce((value,key)=>BigInt(key)>value?BigInt(key):value,-1n);
  return (max+1n).toString().padStart(Math.max(10,...keys.map(key=>key.length)),'0');
}
/** Move the entire section atomically, keeping its task IDs, order and history. */
export function moveSectionToCategory(data:Snapshot,id:string,categoryId:string):Change[]{
  const section=data.sections.find(s=>s.id===id&&!s.deletedAt);
  if(!section||!data.categories.some(c=>c.id===section.categoryId&&!c.deletedAt))throw Error('이동할 섹션이 없습니다.');
  if(!data.categories.some(c=>c.id===categoryId&&!c.deletedAt))throw Error('이동할 카테고리가 없습니다.');
  if(section.categoryId===categoryId)return [];
  const now=new Date().toISOString();
  return [{entity:'sections',value:{...section,categoryId,sortKey:appendGroupKey(data.sections.filter(s=>s.categoryId===categoryId)),updatedAt:now}},
    ...data.tasks.filter(t=>t.sectionId===id).map(t=>({entity:'tasks' as const,value:{...t,categoryId,updatedAt:now}}))];
}
export function createCategory(data:Snapshot,name:string):Category{
  const now=new Date().toISOString();return {id:crypto.randomUUID(),name:name.trim(),sortKey:appendGroupKey(data.categories.filter(c=>c.id!=='inbox').map(c=>({...c,sortKey:projectOrderKey(c)}))),createdAt:now,updatedAt:now,deletedAt:null};
}
export function createSection(data:Snapshot,categoryId:string,name:string):Section{
  const now=new Date().toISOString();return {id:crypto.randomUUID(),categoryId,name:name.trim(),sortKey:appendGroupKey(data.sections.filter(s=>s.categoryId===categoryId)),createdAt:now,updatedAt:now,deletedAt:null};
}
export function tombstone(data:Snapshot,entity:'categories'|'sections',id:string):Change[]{
  if(entity==='categories'&&id==='inbox')return [];
  const now=new Date().toISOString(),row=data[entity].find(item=>item.id===id);if(!row)return [];
  const changes:Change[]=[{entity,value:{...row,deletedAt:now,updatedAt:now}}];
  if(entity==='categories')for(const section of active(data.sections).filter(s=>s.categoryId===id))changes.push({entity:'sections',value:{...section,deletedAt:now,updatedAt:now}});
  for(const task of active(data.tasks).filter(t=>entity==='categories'?t.categoryId===id:t.sectionId===id))changes.push({entity:'tasks',value:{...task,deletedAt:now,updatedAt:now}});
  return changes;
}
export function restoreTask(data:Snapshot,task:Task):Change[]{
  task=data.tasks.find(current=>current.id===task.id)??task;
  const now=new Date().toISOString(),category=active(data.categories).some(c=>c.id===task.categoryId)?task.categoryId:'inbox';
  const section=category===task.categoryId&&active(data.sections).some(s=>s.id===task.sectionId&&s.categoryId===category)?task.sectionId:null;
  return [{entity:'tasks',value:{...task,categoryId:category,sectionId:section,deletedAt:null,updatedAt:now}}];
}
export function restoreGroup(data:Snapshot,entity:'categories'|'sections',id:string):Change[]{
  const row=data[entity].find(item=>item.id===id);
  if(!row?.deletedAt)return [];
  const stamp=row.deletedAt,now=new Date().toISOString(),categoryId=entity==='categories'?row.id:(row as Section).categoryId;
  if(entity==='sections'&&!data.categories.some(c=>c.id===categoryId&&!c.deletedAt))return [];
  const changes:Change[]=[{entity,value:{...row,deletedAt:null,updatedAt:now}}];
  const restoredSections=entity==='categories'?data.sections.filter(s=>s.categoryId===id&&s.deletedAt===stamp):[];
  for(const section of restoredSections)changes.push({entity:'sections',value:{...section,deletedAt:null,updatedAt:now}});
  const availableSections=new Set(data.sections.filter(s=>s.categoryId===categoryId&&(!s.deletedAt||restoredSections.some(restored=>restored.id===s.id)||(entity==='sections'&&s.id===id))).map(s=>s.id));
  for(const task of data.tasks){
    if(task.deletedAt!==stamp||task.categoryId!==categoryId)continue;
    if(entity==='sections'&&task.sectionId!==id)continue;
    if(task.sectionId&&!availableSections.has(task.sectionId))continue;
    changes.push({entity:'tasks',value:{...task,deletedAt:null,updatedAt:now}});
  }
  return changes;
}
