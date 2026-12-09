import {addDays,dateKey,dayDifference} from './domain';
import type {Category,Task} from './types';

export type DdayDisplay='timeline'|'projects'|'calendar';
export const ddayDisplayKey='slate.dday.display.v1';
export const parseDdayDisplay=(value:unknown):DdayDisplay=>value==='calendar'||value==='projects'?value:'timeline';
export type DdayCalendarMode='periods'|'deadlines';
export const ddayCalendarModeKey='slate.dday.calendar-mode.v1';
export const parseDdayCalendarMode=(value:unknown):DdayCalendarMode=>value==='deadlines'?'deadlines':'periods';
export const validDeadlineDate=(value:string|null):value is string=>!!value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>='1000-01-01'&&Number.isFinite(new Date(value+'T12:00:00Z').getTime())&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export const validDdayItems=(tasks:Task[])=>[...new Map(tasks.filter(task=>task.ddayEnabled&&validDeadlineDate(task.deadlineDate)&&!task.deletedAt).map(task=>[task.id,task])).values()];
export function ddayCalendarLabel(deadline:string,today:string){const days=dayDifference(deadline,today);return days===0?'D-Day':days>0?`D-${days}`:`D+${-days}`;}
export function shiftDdayMonth(month:string,offset:number){const [year,number]=month.split('-').map(Number);return dateKey(new Date(year,number-1+offset,1,12)).slice(0,7);}

/** Shared with the timeline and group rail: stable category identity, theme-aware colors. */
export function ddayCategoryColors(categories:Category[]):Map<string,string>{
 const stable=[...categories].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
 return new Map(stable.map((category,index)=>[category.id,`var(--timeline-group-${index%12})`]));
}
export function ddayCalendarColors(tasks:Task[],categories?:Category[]):Map<string,string>{
 if(categories){const colors=ddayCategoryColors(categories);return new Map(validDdayItems(tasks).map(task=>[task.id,colors.get(task.categoryId)??'var(--accent)']));}
 // Legacy callers retain their deterministic item palette.
 const ids=validDdayItems(tasks).map(task=>task.id).sort();return new Map(ids.map((id,index)=>[id,`hsl(${(216+index*137.508)%360} 62% 30%)`]));
}
const taskOrder=(a:Task,b:Task)=>a.sortKey.localeCompare(b.sortKey)||a.id.localeCompare(b.id);
export function ddayDeadlineGroups(tasks:Task[],selected:string|null=null):Map<string,Task[]>{
 const groups=new Map<string,Task[]>();
 for(const task of validDdayItems(tasks)){const day=task.deadlineDate!;if(!groups.has(day))groups.set(day,[]);groups.get(day)!.push(task);}
 for(const items of groups.values())items.sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||taskOrder(a,b));
 return groups;
}
export function ddayCalendarSummary(tasks:Task[],today:string,month:string){
 const items=validDdayItems(tasks);return {total:items.length,today:items.filter(t=>t.deadlineDate===today).length,week:items.filter(t=>t.deadlineDate!>=today&&t.deadlineDate!<=addDays(today,7)).length,month:items.filter(t=>t.deadlineDate!.startsWith(month+'-')).length};
}
export function ddayUpcomingItems(tasks:Task[],today:string){return validDdayItems(tasks).filter(t=>t.deadlineDate!>=today).sort((a,b)=>a.deadlineDate!.localeCompare(b.deadlineDate!)||taskOrder(a,b));}
export interface DdayCalendarSegment {task:Task;lane:number;column:number;span:number;start:string;end:string;starts:boolean;ends:boolean;deadline:boolean;past:boolean}
export interface DdayCalendarWeek {start:string;days:string[];segments:DdayCalendarSegment[];hiddenPeriods:Task[];candidateCount:number}
export function ddayWeekStart(day:string){const weekday=new Date(day+'T12:00:00').getDay();return addDays(day,-((weekday+6)%7));}
/** Prefer a real deadline, rather than the empty first weeks of its month. */
export function ddayCalendarFocusDate(tasks:Task[],today:string,selected:string|null=null,month?:string):string{
 const items=validDdayItems(tasks).filter(task=>!month||task.deadlineDate!.startsWith(month+'-'));
 const chosen=items.find(task=>task.id===selected);if(chosen)return chosen.deadlineDate!;
 const dates=items.map(task=>task.deadlineDate!).sort();
 return dates.find(day=>day>=today)??dates.at(-1)??(month&&month!==today.slice(0,7)?`${month}-01`:today);
}
export function ddayCalendarLayout(tasks:Task[],month:string,today:string,selected:string|null=null,showPeriods=true):{weeks:DdayCalendarWeek[];items:Task[];lanes:number;deadlines:Map<string,Task[]>}{
 if(!/^\d{4}-\d{2}$/.test(month)||!validDeadlineDate(`${month}-01`)||!validDeadlineDate(today))throw new RangeError('Invalid D-Day calendar date');
 const [year,number]=month.split('-').map(Number),first=new Date(year,number-1,1,12),offset=(first.getDay()+6)%7;
 const daysInMonth=new Date(year,number,0,12).getDate(),weekCount=Math.ceil((offset+daysInMonth)/7),start=addDays(`${month}-01`,-offset);
 return ddayCalendarWeekLayout(tasks,start,weekCount,today,selected,showPeriods);
}
/** One uninterrupted Monday-first range; month boundaries never duplicate a week. */
export function ddayCalendarWeekLayout(tasks:Task[],start:string,weekCount:number,today:string,selected:string|null=null,showPeriods=true):{weeks:DdayCalendarWeek[];items:Task[];lanes:number;deadlines:Map<string,Task[]>}{
 if(!validDeadlineDate(start)||!validDeadlineDate(today)||ddayWeekStart(start)!==start||!Number.isInteger(weekCount)||weekCount<1||weekCount>5200)throw new RangeError('Invalid D-Day week range');
 const end=addDays(start,weekCount*7-1);if(!validDeadlineDate(end))throw new RangeError('Invalid D-Day week range');
 const available=validDdayItems(tasks),deadlines=ddayDeadlineGroups(available,selected);
 const range=(task:Task)=>({start:task.deadlineDate!<today?task.deadlineDate!:today,end:task.deadlineDate!>today?task.deadlineDate!:today});
 const periods=showPeriods?available.filter(task=>task.deadlineDate!>today||(task.id===selected&&task.deadlineDate!<today)):[];
 const periodIds=new Set(periods.map(task=>task.id));
 const items=available.filter(task=>task.deadlineDate!>=start&&task.deadlineDate!<=end||periodIds.has(task.id)&&range(task).start<=end&&range(task).end>=start).sort((a,b)=>a.deadlineDate!.localeCompare(b.deadlineDate!)||taskOrder(a,b));
 let previous=new Map<string,number>();
 const weeks=Array.from({length:weekCount},(_,index)=>{
  const weekStart=addDays(start,index*7),weekEnd=addDays(weekStart,6),days=Array.from({length:7},(_,day)=>addDays(weekStart,day));
  const candidates=periods.filter(task=>{const r=range(task);return r.start<=weekEnd&&r.end>=weekStart;}).sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||a.deadlineDate!.localeCompare(b.deadlineDate!)||a.id.localeCompare(b.id));
  const visible=candidates.slice(0,3),lanes=new Map<string,number>(),used=new Set<number>();
  for(const task of visible){const lane=previous.get(task.id);if(lane!==undefined&&!used.has(lane)){lanes.set(task.id,lane);used.add(lane);}}
  for(const task of visible)if(!lanes.has(task.id)){const lane=[0,1,2].find(value=>!used.has(value))!;lanes.set(task.id,lane);used.add(lane);}
  const segments=visible.map((task):DdayCalendarSegment=>{const r=range(task),a=r.start<weekStart?weekStart:r.start,b=r.end>weekEnd?weekEnd:r.end;return {task,lane:lanes.get(task.id)!,column:dayDifference(a,weekStart),span:dayDifference(b,a)+1,start:a,end:b,starts:a===r.start,ends:b===r.end,deadline:task.deadlineDate!>=a&&task.deadlineDate!<=b,past:task.deadlineDate!<today};});
  previous=lanes;return {start:weekStart,days,segments,hiddenPeriods:candidates.slice(3),candidateCount:candidates.length};
 });return {weeks,items,lanes:3,deadlines};
}
