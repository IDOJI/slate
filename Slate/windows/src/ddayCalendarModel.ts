import {addDays,dateKey,dayDifference} from './domain';
import type {Task} from './types';

export type DdayDisplay='timeline'|'calendar';
export const ddayDisplayKey='slate.dday.display.v1';
export const parseDdayDisplay=(value:unknown):DdayDisplay=>value==='calendar'?'calendar':'timeline';
const validDate=(value:string|null):value is string=>!!value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&dateKey(new Date(`${value}T12:00:00`))===value;
export function ddayCalendarLabel(deadline:string,today:string){const days=dayDifference(deadline,today);return days===0?'D-Day':days>0?`D-${days}`:`D+${-days}`;}
export function shiftDdayMonth(month:string,offset:number){const [year,number]=month.split('-').map(Number);return dateKey(new Date(year,number-1+offset,1,12)).slice(0,7);}

/** Color allocation uses the full D-Day universe, never the month or category filter. */
export function ddayCalendarColors(tasks:Task[]):Map<string,string>{
  const ids=[...new Set(tasks.filter(task=>task.ddayEnabled&&validDate(task.deadlineDate)&&!task.deletedAt).map(task=>task.id))].sort();
  return new Map(ids.map((id,index)=>[id,`hsl(${(216+index*137.508)%360} 62% 30%)`]));
}
export interface DdayCalendarSegment {task:Task;lane:number;column:number;span:number;start:string;end:string;starts:boolean;ends:boolean;deadline:boolean;past:boolean}
export interface DdayCalendarWeek {start:string;days:string[];segments:DdayCalendarSegment[]}
export function ddayCalendarLayout(tasks:Task[],month:string,today:string):{weeks:DdayCalendarWeek[];items:Task[];lanes:number}{
  if(!/^\d{4}-\d{2}$/.test(month)||!validDate(`${month}-01`)||!validDate(today))throw new RangeError('Invalid D-Day calendar date');
  const [year,number]=month.split('-').map(Number),first=new Date(year,number-1,1,12),offset=(first.getDay()+6)%7;
  const daysInMonth=new Date(year,number,0,12).getDate(),weekCount=Math.ceil((offset+daysInMonth)/7),start=addDays(`${month}-01`,-offset),end=addDays(start,weekCount*7-1);
  const available=tasks.filter(task=>task.ddayEnabled&&validDate(task.deadlineDate)&&!task.deletedAt);
  const range=(task:Task)=>({start:task.deadlineDate!<today?task.deadlineDate!:today,end:task.deadlineDate!>today?task.deadlineDate!:today});
  const items=available.filter(task=>{const r=range(task);return r.start<=end&&r.end>=start;}).sort((a,b)=>a.deadlineDate!.localeCompare(b.deadlineDate!)||a.id.localeCompare(b.id));
  const weeks=Array.from({length:weekCount},(_,index)=>{
    const weekStart=addDays(start,index*7),weekEnd=addDays(weekStart,6),days=Array.from({length:7},(_,day)=>addDays(weekStart,day));
    const segments=items.flatMap((task,lane):DdayCalendarSegment[]=>{
      const r=range(task);if(r.start>weekEnd||r.end<weekStart)return [];
      const segmentStart=r.start<weekStart?weekStart:r.start,segmentEnd=r.end>weekEnd?weekEnd:r.end;
      return [{task,lane,column:dayDifference(segmentStart,weekStart),span:dayDifference(segmentEnd,segmentStart)+1,start:segmentStart,end:segmentEnd,starts:segmentStart===r.start,ends:segmentEnd===r.end,deadline:task.deadlineDate!>=segmentStart&&task.deadlineDate!<=segmentEnd,past:task.deadlineDate!<today}];
    });return {start:weekStart,days,segments};
  });return {weeks,items,lanes:Math.max(2,items.length)};
}
