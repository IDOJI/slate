import {useCallback,useEffect,useRef,useState} from 'react';
import {bridge} from './bridge';
import {addDays,dateKey} from './domain';
import {validTimeRange} from './timetable';
import {googleTaskId} from './googleImport';
import type {Task} from './types';
import type {TimeTableExternalEvent} from './TimeTable.tsx';
import {icalEventsForDay} from './icalCalendar';

export interface GoogleStatus {configured:boolean;connected:boolean;connecting:boolean;lastError:string;calendarName?:string;lastSyncedAt?:string;mode?:string;accountEmail?:string;needsReconnect?:boolean;oauth?:GoogleStatus}
export interface GoogleCalendar {id:string;summary:string;primary?:boolean;accessRole:string;timeZone?:string}
export interface GoogleEvent {id:string;etag?:string;recurringEventId?:string;summary?:string;description?:string;htmlLink?:string;status?:string;start:{date?:string;dateTime?:string};end:{date?:string;dateTime?:string};extendedProperties?:{private?:Record<string,string>}}
export interface GoogleDayEvent extends TimeTableExternalEvent {calendarId:string;googleId:string;etag?:string;notes:string;htmlLink:string;scheduledDate:string}
export type GoogleEdit={title?:string;notes?:string;startMinute?:number;endMinute?:number};
export type GoogleBridge=<T>(method:string,args?:unknown)=>Promise<T>;
let selectionQueue:Promise<void>=Promise.resolve();
const pendingGoogleWrites=new Set<Promise<unknown>>();
export async function flushGoogleCalendarSettings():Promise<void> {let pending:Promise<void>;do{pending=selectionQueue;await Promise.all([pending,...pendingGoogleWrites]);}while(pending!==selectionQueue||pendingGoogleWrites.size);}
export const canWriteGoogleCalendar=(calendar:GoogleCalendar|null|undefined)=>calendar?.accessRole==='owner'||calendar?.accessRole==='writer';
const localDay=(date:string)=>new Date(`${date}T00:00:00`);

export function googleDayBounds(date:string):{timeMin:string;timeMax:string} {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||dateKey(localDay(date))!==date)throw new Error('올바른 날짜를 선택해 주세요.');
  return {timeMin:localDay(date).toISOString(),timeMax:localDay(addDays(date,1)).toISOString()};
}
export function googleEventForDay(event:GoogleEvent,calendarId:string,date:string):GoogleDayEvent|null {
  if(event.status==='cancelled'||!event.id||!event.start||!event.end)return null;
  const title=event.summary?.trim()||'제목 없는 Google 일정';
  const base={id:`${calendarId}:${event.id}`,googleId:event.id,calendarId,etag:event.etag,recurring:!!event.recurringEventId,title,notes:event.description??'',htmlLink:event.htmlLink??'',scheduledDate:date};
  if(event.start.date&&event.end.date) {
    if(event.start.date>date||event.end.date<=date)return null;
    return {...base,startMinute:0,endMinute:1440,allDay:true};
  }
  const start=new Date(event.start.dateTime??''),end=new Date(event.end.dateTime??''),from=localDay(date),to=localDay(addDays(date,1));
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end<=from||start>=to)return null;
  const startMinute=start<from?0:start.getHours()*60+start.getMinutes();
  const endMinute=end>=to?1440:end.getHours()*60+end.getMinutes();
  if(endMinute<=startMinute)return null;
  return {...base,startMinute,endMinute,allDay:false,timeEditable:start>=from&&end<=to};
}
export function googleUpdatePayload(event:GoogleDayEvent,changes:GoogleEdit){
 if(!event.editable||!event.etag)throw new Error('Google 계정의 수정 권한으로 연결된 일정을 선택해 주세요.');
 const patch:Record<string,string>={};
 if(changes.title!==undefined){if(!changes.title.trim()||changes.title.length>500)throw new Error('일정 제목을 확인해 주세요.');patch.title=changes.title.trim();}
 if(changes.notes!==undefined){if(changes.notes.length>50000)throw new Error('일정 내용이 너무 깁니다.');patch.notes=changes.notes;}
 if(changes.startMinute!==undefined||changes.endMinute!==undefined){
  if(!event.timeEditable||!validTimeRange(changes.startMinute,changes.endMinute))throw new Error('시작·종료 시간을 확인해 주세요.');
  googleDayBounds(event.scheduledDate);const start=localDay(event.scheduledDate),end=localDay(event.scheduledDate);start.setMinutes(changes.startMinute!);end.setMinutes(changes.endMinute!);patch.start=start.toISOString();patch.end=end.toISOString();
 }
 if(!Object.keys(patch).length)throw new Error('수정할 내용이 없습니다.');
 return {calendarId:event.calendarId,eventId:event.googleId,etag:event.etag,changes:patch};
}
export function googlePushPayload(task:Task,calendar:GoogleCalendar) {
  if(!canWriteGoogleCalendar(calendar))throw new Error('읽기 전용 캘린더에는 할 일을 보낼 수 없습니다.');
  if(!task.scheduledDate||!validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute)||task.deletedAt)throw new Error('날짜와 시작·종료 시간이 있는 할 일을 선택해 주세요.');
  googleDayBounds(task.scheduledDate);
  const start=localDay(task.scheduledDate),end=localDay(task.scheduledDate);start.setMinutes(task.scheduledStartMinute!);end.setMinutes(task.scheduledEndMinute!);
  return {calendarId:calendar.id,taskId:task.id,title:task.title,notes:task.notes,start:start.toISOString(),end:end.toISOString()};
}
export async function googleImportedTaskId(event:GoogleDayEvent):Promise<string> {
  return googleTaskId(event.calendarId,event.googleId,event.scheduledDate);
}
export function googleImportFields(event:GoogleDayEvent) {
  return {title:event.title.slice(0,500),notes:[event.notes,event.htmlLink?`Google Calendar: ${event.htmlLink}`:''].filter(Boolean).join('\n\n').slice(0,50000),scheduledDate:event.scheduledDate,
    scheduledStartMinute:event.allDay?null:event.startMinute,scheduledEndMinute:event.allDay?null:event.endMinute};
}

export function useGoogleCalendar(date:string,call:GoogleBridge=bridge) {
  const [status,setStatus]=useState<GoogleStatus|null>(null),[calendars,setCalendars]=useState<GoogleCalendar[]>([]),[calendarId,setCalendarIdState]=useState(''),[events,setEvents]=useState<GoogleDayEvent[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [selectionLoaded,setSelectionLoaded]=useState(false),[selectionError,setSelectionError]=useState('');
  const revision=useRef(0),mounted=useRef(true),choiceRevision=useRef(0),committedChoice=useRef(''),writing=useRef(false);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{let alive=true;void call<string|null>('settings.get',{key:'google.calendarId'}).then(saved=>{if(!alive)return;committedChoice.current=typeof saved==='string'?saved:'';setCalendarIdState(committedChoice.current);}).catch(()=>{if(alive)setSelectionError('저장된 Google 캘린더 선택을 불러오지 못했습니다.');}).finally(()=>{if(alive)setSelectionLoaded(true);});return()=>{alive=false;};},[call]);
  const loadStatus=useCallback(async()=>{const next=await call<GoogleStatus>('google.status');if(mounted.current)setStatus(next);return next;},[call]);
  const refresh=useCallback(async(force=false)=>{
    if(writing.current)return;
    const version=++revision.current;setBusy(true);setError('');
    try {
      const state=await loadStatus();
      if(!state.connected||state.connecting){if(version===revision.current){setCalendars([]);setEvents([]);}return;}
      const result=await call<{items:GoogleCalendar[]}>('google.calendars');
      if(version!==revision.current||!mounted.current)return;
      const list=result.items.filter(item=>item.id&&item.accessRole!=='freeBusyReader');setCalendars(list);
      const chosen=list.find(item=>item.id===calendarId)??list.find(item=>item.primary)??list[0];
      if(!chosen){setEvents([]);return;}setCalendarIdState(chosen.id);
      const resultEvents=await call<{items?:GoogleEvent[];ics?:string;lastSyncedAt?:string}>('google.events',{calendarId:chosen.id,...googleDayBounds(date),force});
      const dayEvents=typeof resultEvents.ics==='string'?icalEventsForDay(resultEvents.ics,date):resultEvents.items??[];
      if(version===revision.current&&mounted.current){setEvents(dayEvents.map((item):GoogleDayEvent|null=>{const event=googleEventForDay(item,chosen.id,date);return event?{...event,editable:state.mode==='oauth'&&canWriteGoogleCalendar(chosen)&&!!item.etag}:null;}).filter((item):item is GoogleDayEvent=>!!item));setStatus(previous=>previous?{...previous,lastSyncedAt:resultEvents.lastSyncedAt??new Date().toISOString(),lastError:''}:previous);}
    } catch(cause) {if(version===revision.current&&mounted.current)setError(cause instanceof Error?cause.message:String(cause));}
    finally {if(version===revision.current&&mounted.current)setBusy(false);}
  },[call,calendarId,date,loadStatus]);
  const refreshLatest=useRef(refresh);refreshLatest.current=refresh;
  useEffect(()=>{mounted.current=true;if(selectionLoaded)void refresh();return()=>{mounted.current=false;revision.current++;};},[refresh,selectionLoaded]);
  useEffect(()=>{if(!status?.connecting)return;const timer=setInterval(()=>void loadStatus().then(next=>{if(!next.connecting)void refresh();}).catch(()=>{}),1500);return()=>clearInterval(timer);},[status?.connecting,loadStatus,refresh]);
  useEffect(()=>{if(!status?.connected)return;const timer=setInterval(()=>void refresh(),status.mode==='oauth'?60000:5*60*1000);const focus=()=>void refresh();window.addEventListener('focus',focus);return()=>{clearInterval(timer);window.removeEventListener('focus',focus);};},[status?.connected,status?.mode,refresh]);
  const update=async(event:GoogleDayEvent,changes:GoogleEdit)=>{
    if(writing.current)throw new Error('이전 일정 수정을 저장 중입니다.');
    const payload=googleUpdatePayload(event,changes);writing.current=true;setSaving(true);revision.current++;setError('');
    try{const operation=call<GoogleEvent>('google.update',payload);pendingGoogleWrites.add(operation);const finished=()=>pendingGoogleWrites.delete(operation);void operation.then(finished,finished);await operation;}
    catch(cause){throw new Error(cause instanceof Error?cause.message:String(cause));}
    finally{writing.current=false;if(mounted.current){setSaving(false);await refreshLatest.current(true);}}
  };
  const setCalendarId=(id:string)=>{const request=++choiceRevision.current;revision.current++;setEvents([]);setCalendarIdState(id);setSelectionError('');selectionQueue=selectionQueue.then(async()=>{try{await call('settings.set',{key:'google.calendarId',value:id});committedChoice.current=id;}catch{if(mounted.current&&choiceRevision.current===request){setCalendarIdState(committedChoice.current);setSelectionError('Google 캘린더 선택을 저장하지 못해 이전 선택으로 돌아갔습니다.');}}});};
  return {status,calendars,calendarId,setCalendarId,events,busy:busy||saving,saving,error:error||selectionError,refresh,update};
}
