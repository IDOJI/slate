import {active,compareCategoryTasks,isManualTaskGroup,moveTaskInView,orderedGroups,visibleTasks} from './domain';
import {taskListDate} from './taskDates';
import type {Change,CompletionDisplay,Snapshot,Task,View} from './types';

/** Move each selected run one visible position, preserving selected/unselected order.
 * Project/Inbox section headings are movable boundaries, including empty ones.
 * Other views keep date/search ordering without changing task ownership/dates.
 */
export function moveTasksInView(data:Snapshot,ids:readonly string[],direction:-1|1,view:View,today:string,calendarDay=today,query='',completionDisplay:CompletionDisplay='hide',visibleIds?:ReadonlySet<string>,sectionScope?:string):Change[]{
 if(view==='trash'||view==='timetable'||view==='routines'||view==='recovery'||view==='attachments')return [];
 const shown=visibleTasks(data,view,today,calendarDay,query,completionDisplay).filter(task=>(!visibleIds||visibleIds.has(task.id))&&(sectionScope===undefined||task.sectionId===sectionScope));
 const requested=new Set(ids),selected=new Set(shown.filter(task=>requested.has(task.id)&&(!task.completedAt||view==='completed'||(!query&&view.startsWith('category:')))).map(task=>task.id));
 if(!selected.size)return [];
 const owned=sectionScope===undefined&&!query&&(view==='inbox'||view.startsWith('category:'));
 if(owned)return moveAcrossSections(data,shown,selected,direction,view);
 if(selected.size===1&&sectionScope===undefined)return moveTaskInView(data,[...selected][0],direction,view,today,calendarDay,query,completionDisplay);
 const group=(task:Task)=>{
  if(view==='dday')return task.deadlineDate??'';
  if(query)return 'search';
  if(view==='today')return taskListDate(task,today)??'';
  if(view==='upcoming')return task.scheduledDate??'';
  if(view==='calendar')return String(task.scheduledDate===calendarDay);
  return 'all';
 };
 const groups=new Map<string,Task[]>();for(const task of shown){const key=group(task);if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(task);}
 const changes:Change[]=[],now=new Date().toISOString();
 for(const visible of groups.values()){
  if(!visible.some(task=>selected.has(task.id)))continue;
  const reordered=[...visible];let moved=false;
  // Up is processed top-first, down bottom-first. Selected neighbors are not
  // swapped with each other, including when a run is pinned at an edge.
  for(let index=direction===-1?1:reordered.length-2;direction===-1?index<reordered.length:index>=0;index-=direction){
   const next=index+direction;
   if(selected.has(reordered[index].id)&&!selected.has(reordered[next].id)){
    [reordered[index],reordered[next]]=[reordered[next],reordered[index]];moved=true;
   }
  }
  if(!moved)continue;
  const rows=visible;
  // Hidden completed rows retain their slots; only visible selected runs move.
  const slots=new Set(visible.map(task=>task.id));let cursor=0;
  const ordered=rows.map(task=>slots.has(task.id)?reordered[cursor++]:task);
  const normalize=new Set(rows.map(task=>task.sortKey)).size!==rows.length;
  const gap=10n**30n/BigInt(rows.length+1);
  ordered.forEach((task,index)=>{
   const sortKey=normalize?(gap*BigInt(index+1)).toString().padStart(30,'0'):rows[index].sortKey;
   if(sortKey!==task.sortKey)changes.push({entity:'tasks',value:{...task,sortKey,updatedAt:now}});
  });
 }
 return changes;
}

type SectionToken={kind:'heading';sectionId:string}|{kind:'task';task:Task};
function moveAcrossSections(data:Snapshot,shown:Task[],selected:Set<string>,direction:-1|1,view:View):Change[]{
 const categoryId=view==='inbox'?'inbox':view.slice(9),groups=orderedGroups(data,categoryId);
 const original=new Map(data.tasks.map(task=>[task.id,task]));
 const visibleByGroup=new Map(groups.map(sectionId=>[sectionId,shown.filter(task=>task.sectionId===sectionId)]));
 const tokens:SectionToken[]=groups.flatMap(sectionId=>[
  ...(sectionId===null?[]:[{kind:'heading' as const,sectionId}]),
  ...visibleByGroup.get(sectionId)!.map(task=>({kind:'task' as const,task}))
 ]);
 const picked=(token:SectionToken)=>token.kind==='task'&&selected.has(token.task.id);
 // A heading is one boundary step. Processing outward-facing rows first moves
 // the entire selected run across it without reversing or splitting that run.
 for(let index=direction===-1?1:tokens.length-2;direction===-1?index<tokens.length:index>=0;index-=direction){
  const neighbor=index+direction;
  if(picked(tokens[index])&&!picked(tokens[neighbor]))[tokens[index],tokens[neighbor]]=[tokens[neighbor],tokens[index]];
 }
 const after=new Map<string|null,Task[]>(groups.map(id=>[id,[]])),destination=new Map<string,string|null>();let sectionId:string|null=null;
 for(const token of tokens){if(token.kind==='heading')sectionId=token.sectionId;else{after.get(sectionId)!.push(token.task);destination.set(token.task.id,sectionId);}}
 const changes:Change[]=[],now=new Date().toISOString();
 for(const group of groups){
  const beforeVisible=visibleByGroup.get(group)!,nextVisible=after.get(group)!;
  if(beforeVisible.length===nextVisible.length&&beforeVisible.every((task,index)=>task.id===nextVisible[index].id))continue;
  const full=active(data.tasks).filter(task=>task.categoryId===categoryId&&task.sectionId===group);
  const automatic=view.startsWith('category:')&&full.length>0&&!isManualTaskGroup(data,full[0]);
  if(automatic)full.sort(compareCategoryTasks);
  const remaining=full.filter(task=>!destination.has(task.id)||destination.get(task.id)===group);
  const existing=nextVisible.filter(task=>task.sectionId===group),incoming=nextVisible.filter(task=>task.sectionId!==group);
  const oldSlots=new Set(beforeVisible.map(task=>task.id));let cursor=0;
  const ordered=remaining.map(task=>oldSlots.has(task.id)?existing[cursor++]:task);
  if(incoming.length){
   const visibleExisting=new Set(existing.map(task=>task.id));let at:number;
   if(direction===1){
    at=ordered.findIndex(task=>visibleExisting.has(task.id));
    if(at<0)at=ordered.findIndex(task=>!task.completedAt);
    if(at<0)at=ordered.length;
   }else{
    at=ordered.length;for(let index=ordered.length-1;index>=0;index--)if(visibleExisting.has(ordered[index].id)){at=index+1;break;}
   }
   ordered.splice(at,0,...incoming.map(task=>({...task,sectionId:group})));
  }
  const membershipChanged=incoming.length>0||remaining.length!==full.length;
  const normalize=automatic||membershipChanged||new Set(full.map(task=>task.sortKey)).size!==full.length;
  const gap=10n**30n/BigInt(ordered.length+1);
  ordered.forEach((task,index)=>{
   const sortKey=normalize?(gap*BigInt(index+1)).toString().padStart(30,'0'):full[index].sortKey;
   const before=original.get(task.id)!;
   if(sortKey!==before.sortKey||task.sectionId!==before.sectionId)changes.push({entity:'tasks',value:{...task,sortKey,updatedAt:now}});
  });
 }
 return changes;
}
