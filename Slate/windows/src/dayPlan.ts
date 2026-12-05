import {patchStudySlot, studyProjections} from './examPlan';
import {earliestTaskDate} from './taskDates';
import {taskPriorityValue} from './eisenhowerModel';
import {DAY_MINUTES, timetableCandidates, validTimeRange, type TimeRange} from './timetable';
import type {Change, Snapshot, Task} from './types';

export type DayPlanRequest = {day:string; start:number; end:number; durations:Record<string,number>};
export type DayPlanEvent = {startMinute:number; endMinute:number; allDay?:boolean};
export type DayPlacement = {id:string; time:TimeRange|null};
export type DayPlan = {placements:DayPlacement[]; overflow:string[]; free:number; required:number};

export const nextPlanningMinute=(now=new Date())=>now.getHours()*60+now.getMinutes()+1;

export function dayPlanDuration(task:Task):number {
  return validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute)
    ? task.scheduledEndMinute!-task.scheduledStartMinute! : 30;
}

export function scheduledToday(task:Task, day:string):boolean {
  return task.scheduledDate===day&&validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute);
}

export function dayPlanCandidates(tasks:Task[],day:string):Task[] {
  return tasks.flatMap(task=>{
    const date=earliestTaskDate(task);
    if(task.completedAt||task.deletedAt||date===null||date>day)return [];
    const due=task.deadlineDate??'9999-99-99';
    return [{task,date,due,dueNow:due<=day,priority:taskPriorityValue(task)}];
  }).sort((a,b)=>{
    const importance=Number(b.priority.important===true)-Number(a.priority.important===true);
    const urgency=Number(b.priority.urgent===true)-Number(a.priority.urgent===true);
    if(a.dueNow!==b.dueNow)return Number(b.dueNow)-Number(a.dueNow);
    // Without a priority flag, protect a deadline that can still be met today.
    if(a.dueNow&&b.dueNow){
      const todayFirst=Number(b.due===day)-Number(a.due===day);
      if(urgency||importance||todayFirst)return urgency||importance||todayFirst;
    }
    return a.due.localeCompare(b.due)||importance||urgency||a.date.localeCompare(b.date)
      ||a.task.title.localeCompare(b.task.title)||a.task.id.localeCompare(b.task.id);
  }).map(({task})=>task);
}

export function remainingDayPlan(all:Task[],candidates:Task[],events:DayPlanEvent[],request:DayPlanRequest,earliest:number):DayPlan {
  const {day,durations,end}=request;
  const start=Math.max(request.start,earliest);
  const selected=candidates.filter(task=>Object.hasOwn(durations,task.id));
  const selectedIds=new Set(selected.map(task=>task.id));
  const fixed=all.filter(task=>!selectedIds.has(task.id)&&!task.completedAt&&scheduledToday(task,day))
    .map(task=>({start:task.scheduledStartMinute!,end:task.scheduledEndMinute!}));
  for(const event of events){
    if(!event.allDay&&validTimeRange(event.startMinute,event.endMinute))fixed.push({start:event.startMinute,end:event.endMinute});
  }
  fixed.sort((a,b)=>a.start-b.start);
  const gaps:TimeRange[]=[];
  let cursor=start;
  if(validTimeRange(start,end)){
    for(const block of fixed){
      if(block.start>=end)break;
      if(block.start>cursor)gaps.push({start:cursor,end:block.start});
      cursor=Math.max(cursor,block.end);
    }
    if(cursor<end)gaps.push({start:cursor,end});
  }
  const free=gaps.reduce((total,gap)=>total+gap.end-gap.start,0);
  const placements:DayPlacement[]=[],overflow:string[]=[];
  let required=0;
  for(const task of selected){
    const duration=durations[task.id];
    if(!Number.isInteger(duration)||duration<1||duration>DAY_MINUTES)throw Error('소요 시간을 1~1440분으로 입력하세요.');
    required+=duration;
    const gap=gaps.find(gap=>gap.end-gap.start>=duration);
    if(gap){
      const time={start:gap.start,end:gap.start+duration};
      gap.start=time.end;
      placements.push({id:task.id,time});
    }else{
      overflow.push(task.id);
      if(scheduledToday(task,day))placements.push({id:task.id,time:null});
    }
  }
  return {placements,overflow,free,required};
}

export function timetablePlanRows(stored:Snapshot,visible:Snapshot):Task[] {
  const tasks=timetableCandidates(visible);
  const studySlots=[...studyProjections(stored,tasks).values()].map(slot=>slot.task).filter(task=>task.scheduledDate);
  return [...tasks,...studySlots];
}

export function dayPlanChanges(data:Snapshot,day:string,placements:DayPlacement[]):Change[] {
  const working={...data,tasks:[...data.tasks]};
  const positions=new Map(working.tasks.map((task,index)=>[task.id,index]));
  const changes=new Map<string,Change>();
  const now=new Date().toISOString();
  for(const {id,time} of placements){
    const patch={scheduledDate:day,scheduledStartMinute:time?.start??null,scheduledEndMinute:time?.end??null};
    const index=positions.get(id);
    if(index!==undefined){
      const task=working.tasks[index];
      if(task.scheduledDate===day&&task.scheduledStartMinute===patch.scheduledStartMinute&&task.scheduledEndMinute===patch.scheduledEndMinute)continue;
      changes.set(id,{entity:'tasks',before:task,value:{...task,...patch,updatedAt:now}});
      continue;
    }
    const edits=patchStudySlot(working,id,patch);
    for(const edit of edits){
      const position=positions.get(edit.value.id)!;
      const before=data.tasks[position];
      working.tasks[position]=edit.value as Task;
      changes.set(edit.value.id,{...edit,before});
    }
  }
  return [...changes.values()];
}
