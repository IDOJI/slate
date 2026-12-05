import {useCallback,useEffect,useRef,useState} from 'react';
import {bridge} from './bridge';
import {addDays,dateKey} from './domain';
import {validTimeRange} from './timetable';
import {googleTaskId} from './googleImport';
import type {Task} from './types';
import type {TimeTableExternalEvent} from './TimeTable.tsx';
import {icalFeedForDay} from './icalCalendar';
import {googleHex,googleCalendarColor,googleEventColor,type GooglePalette} from './googleColors';
import {GoogleSync} from './googleSync';

export interface GoogleStatus {configured:boolean;connected:boolean;connecting:boolean;lastError:string;calendarName?:string;lastSyncedAt?:string;mode?:string;accountEmail?:string;needsReconnect?:boolean;readOnly?:boolean;canCreate?:boolean;canDelete?:boolean;developerSettings?:boolean;incrementalSync?:boolean;multiCalendar?:boolean;icalConnected?:boolean;oauth?:GoogleStatus}
export interface GoogleCalendar {id:string;summary:string;summaryOverride?:string;primary?:boolean;accessRole:string;timeZone?:string;source?:'ical'|'oauth';colorId?:string;backgroundColor?:string;foregroundColor?:string}
export interface GoogleEvent {id:string;etag?:string;recurringEventId?:string;summary?:string;description?:string;htmlLink?:string;status?:string;colorId?:string;backgroundColor?:string;start:{date?:string;dateTime?:string};end:{date?:string;dateTime?:string};extendedProperties?:{private?:Record<string,string>}}
export interface GoogleDayEvent extends TimeTableExternalEvent {calendarId:string;googleId:string;etag?:string;notes:string;htmlLink:string;scheduledDate:string}
export type GoogleEdit={title?:string;notes?:string;startMinute?:number;endMinute?:number};
export type GoogleCreate={requestId:string;calendarId:string;title:string;notes:string;date:string;allDay:boolean;start:string;end:string};
export type GoogleBridge=<T>(method:string,args?:unknown)=>Promise<T>;
let selectionQueue:Promise<void>=Promise.resolve();
export async function flushGoogleCalendarSettings():Promise<void> {let pending:Promise<void>;do{pending=selectionQueue;await pending;}while(pending!==selectionQueue);}
export const canWriteGoogleCalendar=(calendar:GoogleCalendar|null|undefined)=>calendar?.accessRole==='owner'||calendar?.accessRole==='writer';
const localDay=(date:string)=>new Date(`${date}T00:00:00`);
export function googleReadOnlyStatus(status:GoogleStatus):GoogleStatus {
  return {...status,readOnly:true,canCreate:false,canDelete:false,...(status.oauth?{oauth:googleReadOnlyStatus(status.oauth)}:{})};
}
export function googleEventUrl(event:Pick<GoogleDayEvent,'htmlLink'|'scheduledDate'>):string {
  try{const url=new URL(event.htmlLink);if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(url.hostname==='calendar.google.com'||url.hostname==='www.google.com'&&url.pathname.startsWith('/calendar/')))return url.href;}catch{}
  googleDayBounds(event.scheduledDate);
  return `https://calendar.google.com/calendar/u/0/r/day/${event.scheduledDate.split('-').map(Number).join('/')}`;
}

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
 if(event.recurring)throw new Error('반복 일정의 개별 수정은 Google Calendar에서 진행해 주세요.');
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
export function googleCreatePayload(draft:GoogleCreate){
 googleDayBounds(draft.date);
 if(!draft.title.trim()||draft.title.length>500||draft.notes.length>50000)throw new Error('일정 제목과 내용을 확인해 주세요.');
 const base={calendarId:draft.calendarId,requestId:draft.requestId,title:draft.title.trim(),notes:draft.notes};
 if(draft.allDay)return {...base,startDate:draft.date,endDate:addDays(draft.date,1)};
 const parse=(text:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)?Number(text.slice(0,2))*60+Number(text.slice(3)):NaN;
 const start=parse(draft.start),end=parse(draft.end);if(!validTimeRange(start,end))throw new Error('시작·종료 시간을 확인해 주세요.');
 const a=localDay(draft.date),b=localDay(draft.date);a.setMinutes(start);b.setMinutes(end);return {...base,start:a.toISOString(),end:b.toISOString()};
}
export function googleDeletePayload(event:GoogleDayEvent){
 if(!event.editable||!event.etag||event.recurring)throw new Error('수정 가능한 일반 Google 일정을 선택해 주세요.');
 return {calendarId:event.calendarId,eventId:event.googleId,etag:event.etag};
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
  const [loadedDay,setLoadedDay]=useState<string|null>(null);
  const [selectionLoaded,setSelectionLoaded]=useState(false),[selectionError,setSelectionError]=useState('');
  const [selectedIds,setSelectedIds]=useState<string[]|null>(null),[autoSync,setAutoSyncState]=useState(true);
  const [calendarColors,setCalendarColors]=useState<Record<string,string>>({});
  const palette=useRef<GooglePalette|null>(null),savedColors=useRef<Record<string,string>>({});
  const sync=useRef(new GoogleSync()),account=useRef('');
  const revision=useRef(0),mounted=useRef(true),choiceRevision=useRef(0),committedChoice=useRef('');
  const saving=false;
  useEffect(()=>{setEvents([]);setLoadedDay(null);},[date]);
  useEffect(()=>{let alive=true;const load=()=>{void Promise.all(['google.calendarId','google.calendarIds','google.autoSync','google.calendarColors'].map(key=>call<string|null>('settings.get',{key}))).then(([saved,ids,automatic,colors])=>{if(!alive)return;committedChoice.current=typeof saved==='string'?saved:'';setCalendarIdState(committedChoice.current);if(ids){const parsed:unknown=JSON.parse(ids);if(Array.isArray(parsed)&&parsed.every(id=>typeof id==='string'))setSelectedIds(parsed);}if(colors){const parsed:unknown=JSON.parse(colors);if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)){const valid=Object.fromEntries(Object.entries(parsed).filter(([,color])=>googleHex(color)));savedColors.current=valid;setCalendarColors(valid);}}setAutoSyncState(automatic!=='false');}).catch(()=>{if(alive)setSelectionError('저장된 Google 캘린더 선택을 불러오지 못했습니다.');}).finally(()=>{if(alive)setSelectionLoaded(true);});};load();window.addEventListener('slate-calendar-sharing-applied',load);return()=>{alive=false;window.removeEventListener('slate-calendar-sharing-applied',load);};},[call]);
  const loadStatus=useCallback(async()=>{const next=googleReadOnlyStatus(await call<GoogleStatus>('google.status'));if(mounted.current)setStatus(next);return next;},[call]);
  const refresh=useCallback(async(force=false,allCalendars=false):Promise<boolean>=>{
    const version=++revision.current;setBusy(true);setError('');
    try {
      const state=await loadStatus();
      if(version!==revision.current||!mounted.current)return false;
      const identity=state.mode+':'+(state.accountEmail??'');
      if(identity!==account.current){sync.current.clear();palette.current=null;account.current=identity;setEvents([]);}
      if(!state.connected||state.connecting){sync.current.clear();setCalendars([]);setEvents([]);return false;}
      const result=await call<{items:GoogleCalendar[]}>('google.calendars');
      if(version!==revision.current||!mounted.current)return false;
      const list=result.items.filter(item=>item.id&&item.accessRole!=='freeBusyReader').map(item=>({...item,summary:item.summaryOverride||item.summary}));
      if(list.some(item=>item.source!=='ical'&&!item.id.startsWith('ical-'))&&(!palette.current||force)){
        try{const colors=await call<GooglePalette>('google.colors');if(version!==revision.current||!mounted.current)return false;if(colors?.event)palette.current=colors;}catch{/* Calendar colors still work when the optional palette request fails. */}
      }
      if(version!==revision.current||!mounted.current)return false;
      setCalendars(list);
      const chosen=list.find(item=>item.id===calendarId)??list.find(item=>item.primary)??list[0];
      if(!chosen){setEvents([]);return true;}setCalendarIdState(chosen.id);
      const visible=selectedIds!==null?list.filter(item=>selectedIds.includes(item.id)):[chosen];
      const combined:GoogleDayEvent[]=[],failures:unknown[]=[],feedColors=new Map<string,string>();
      const visibleIds=new Set(visible.map(calendar=>calendar.id));
      for(const calendar of allCalendars?list:visible){
        if(version!==revision.current||!mounted.current)return false;
        try{
          const resultEvents=state.incrementalSync&&calendar.source!=='ical'?await sync.current.read<GoogleEvent>(call,identity,calendar.id,date,googleDayBounds(date),force):await call<{items?:GoogleEvent[];ics?:string;lastSyncedAt?:string}>('google.events',{calendarId:calendar.id,...googleDayBounds(date),force});
          if(version!==revision.current||!mounted.current)return false;
          if(!visibleIds.has(calendar.id))continue;
          const feed='ics' in resultEvents&&typeof resultEvents.ics==='string'?icalFeedForDay(resultEvents.ics,date):null;
          if(feed?.color)feedColors.set(calendar.id,feed.color);
          const isIcal=calendar.source==='ical'||calendar.id.startsWith('ical-');
          const color=googleCalendarColor({...calendar,backgroundColor:feed?.color??calendar.backgroundColor},palette.current??{},isIcal?calendarColors[calendar.id]:undefined);
          for(const item of feed?.items??resultEvents.items??[]){const event=googleEventForDay(item,calendar.id,date);if(event)combined.push({...event,calendarName:calendar.summary,color:googleEventColor(item,color,palette.current??{}),editable:false,timeEditable:false});}
        }catch(cause){if(!allCalendars)throw cause;failures.push(cause);}
      }
      if(failures.length)throw failures[0];
      if(version===revision.current&&mounted.current){setCalendars(list.map(item=>feedColors.has(item.id)?{...item,backgroundColor:feedColors.get(item.id)}:item));setEvents(combined);setStatus(previous=>previous?{...previous,lastSyncedAt:new Date().toISOString(),lastError:''}:previous);return true;}
      return false;
    } catch(cause) {if(version===revision.current&&mounted.current)setError(cause instanceof Error?cause.message:String(cause));return false;}
    finally {if(version===revision.current&&mounted.current){setLoadedDay(date);setBusy(false);}}
  },[call,calendarId,date,loadStatus,selectedIds,calendarColors]);
  const refreshLatest=useRef(refresh);refreshLatest.current=refresh;
  const fullRefresh=useRef<Promise<boolean>|null>(null);
  const refreshAll=()=>{
    if(fullRefresh.current)return fullRefresh.current;
    const operation=refreshLatest.current(true,true);fullRefresh.current=operation;
    const finished=()=>{if(fullRefresh.current===operation)fullRefresh.current=null;};
    void operation.then(finished,finished);return operation;
  };
  useEffect(()=>{mounted.current=true;if(selectionLoaded)void refresh();return()=>{mounted.current=false;revision.current++;};},[refresh,selectionLoaded]);
  useEffect(()=>{if(!status?.connecting)return;const timer=setInterval(()=>void loadStatus().then(next=>{if(!next.connecting)void refresh();}).catch(()=>{}),1500);return()=>clearInterval(timer);},[status?.connecting,loadStatus,refresh]);
  useEffect(()=>{if(!status?.connected||!autoSync)return;const check=()=>{if(!fullRefresh.current)void refresh();};const timer=setInterval(check,status.mode==='oauth'?60000:5*60*1000);window.addEventListener('focus',check);return()=>{clearInterval(timer);window.removeEventListener('focus',check);};},[status?.connected,status?.mode,refresh,autoSync]);
  const setCalendarId=(id:string)=>{const request=++choiceRevision.current;revision.current++;setEvents([]);setCalendarIdState(id);setSelectionError('');selectionQueue=selectionQueue.then(async()=>{try{await call('settings.set',{key:'google.calendarId',value:id});committedChoice.current=id;}catch{if(mounted.current&&choiceRevision.current===request){setCalendarIdState(committedChoice.current);setSelectionError('Google 캘린더 선택을 저장하지 못해 이전 선택으로 돌아갔습니다.');}}});};
  const readOnly=async():Promise<never>=>{throw new Error('Google 일정은 읽기 전용입니다. Google Calendar에서 수정해 주세요.');};
  // Preserve the hook contract for older callers; no write reaches the bridge.
  const update=(_event:GoogleDayEvent,_changes:GoogleEdit)=>readOnly();
  const push=(_task:Task)=>readOnly(),create=(_draft:GoogleCreate)=>readOnly(),remove=(_event:GoogleDayEvent)=>readOnly();
  const canPush=false;
  const persist=(key:string,value:string,success:()=>void)=>{selectionQueue=selectionQueue.then(async()=>{try{await call('settings.set',{key,value});if(mounted.current){success();setSelectionError('');}}catch{if(mounted.current)setSelectionError('캘린더 설정을 저장하지 못했습니다. 다시 시도해 주세요.');}});return selectionQueue;};
  const toggleCalendar=(id:string,enabled:boolean)=>{const current=selectedIds??[calendarId];const next=enabled?[...new Set([...current,id].filter(Boolean))]:current.filter(value=>value!==id);return persist('google.calendarIds',JSON.stringify(next),()=>{setSelectedIds(next);setEvents([]);});};
  const setAutoSync=(enabled:boolean)=>persist('google.autoSync',String(enabled),()=>setAutoSyncState(enabled));
  const setCalendarColor=(id:string,value:string)=>{const color=googleHex(value);if(value&&!color)return Promise.resolve();selectionQueue=selectionQueue.then(async()=>{const next={...savedColors.current};if(color)next[id]=color;else delete next[id];try{await call('settings.set',{key:'google.calendarColors',value:JSON.stringify(next)});savedColors.current=next;if(mounted.current){setCalendarColors(next);setSelectionError('');}}catch{if(mounted.current)setSelectionError('캘린더 설정을 저장하지 못했습니다. 다시 시도해 주세요.');}});return selectionQueue;};
  return {date,loadedDay,status,calendars,calendarId,setCalendarId,selectedIds:selectedIds??[calendarId],toggleCalendar,autoSync,setAutoSync,calendarColors,setCalendarColor,events,busy:busy||saving,saving,error:error||selectionError,refresh,refreshAll,update,push,create,remove,canPush};
}
