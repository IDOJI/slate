import {dateKey,newTask} from './domain';
import {validTimeRange} from './timetable';
import type {Change,Snapshot,Task} from './types';

export interface GoogleTaskSource {calendarId:string;eventId:string;date:string;title:string;notes?:string;startMinute:number|null;endMinute:number|null}

/** The same occurrence imported on two devices receives the same application ID. */
export async function googleTaskId(calendarId:string,eventId:string,date:string):Promise<string>{
  if(!calendarId||!eventId)throw new Error('가져올 Google 일정을 선택해 주세요.');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([calendarId,eventId,date])));
  return 'google-'+Array.from(new Uint8Array(digest)).slice(0,16).map(n=>n.toString(16).padStart(2,'0')).join('');
}

export function prepareGoogleTask(data:Snapshot,source:GoogleTaskSource,id:string):{task:Task;changes:Change[];created:boolean}{
  if(!/^google-[a-f0-9]{32}$/.test(id)||!source.calendarId||!source.eventId)throw new Error('Google 일정 식별자가 올바르지 않습니다.');
  const date=new Date(`${source.date}T12:00:00`);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(source.date)||Number.isNaN(date.valueOf())||dateKey(date)!==source.date)throw new Error('가져올 일정 날짜가 올바르지 않습니다.');
  if(!(source.startMinute===null&&source.endMinute===null)&&!validTimeRange(source.startMinute,source.endMinute))throw new Error('가져올 시간 범위가 올바르지 않습니다.');
  const existing=data.tasks.find(task=>task.id===id);
  if(existing)return {task:existing,changes:[],created:false};
  const title=(source.title.trim()||'Google 일정').slice(0,500);
  const created=newTask(data,{categoryId:'inbox',sectionId:null,scheduledDate:source.date,scheduledStartMinute:source.startMinute,scheduledEndMinute:source.endMinute},title);
  const task={...created.task,id,notes:[source.notes??'',source.title.length>500?`원래 제목: ${source.title}`:'','Google Calendar에서 가져온 일정'].filter(Boolean).join('\n\n').slice(0,50000)};
  return {task,created:true,changes:created.changes.map(change=>change.entity==='tasks'&&change.value.id===created.task.id?{entity:'tasks',value:task}:change)};
}
