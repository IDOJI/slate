import ICAL from 'ical.js';
import type {GoogleEvent} from './googleCalendar';
import {googleHex} from './googleColors';

/** UI validation mirrors the native host; the host remains the authority. */
export function isPrivateGoogleIcalUrl(value:string):boolean {
 const text=value.trim();if(!text||text.length>=4096)return false;
 try {const url=new URL(text);return url.protocol==='https:'&&url.hostname==='calendar.google.com'&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/calendar\/ical\/[^/]+\/private-[A-Za-z0-9]+\/basic\.ics$/.test(url.pathname);}catch{return false;}
}

// Keep recurrence IDs stable when an individual occurrence moves to another date.
export function icalEventsForDay(text:string,day:string):GoogleEvent[]{return icalFeedForDay(text,day).items;}
export function icalFeedForDay(text:string,day:string):{items:GoogleEvent[];color?:string}{
 const from=new Date(`${day}T00:00:00`),to=new Date(from);to.setDate(to.getDate()+1);
 if(!Number.isFinite(from.getTime())||text.length>8*1024*1024)throw new Error('캘린더 데이터 또는 날짜가 올바르지 않습니다.');
 try{
  const root=new ICAL.Component(ICAL.parse(text));
  if(root.name!=='vcalendar')throw new Error();
  for(const component of root.getAllSubcomponents('vtimezone')){const zone=new ICAL.Timezone({component});ICAL.TimezoneService.register(zone,zone.tzid);}
  const components=root.getAllSubcomponents('vevent');if(components.length>20000)throw new Error('일정이 너무 많아 읽을 수 없습니다.');
  const events=components.map(c=>new ICAL.Event(c)),result=new Map<string,GoogleEvent>();let steps=0;
  const cancelled=(event:ICAL.Event)=>event.component.getFirstPropertyValue('status')==='CANCELLED';
  const cancelledSeries=new Set(events.filter(e=>!e.isRecurrenceException()&&cancelled(e)).map(e=>e.uid));
  const add=(event:ICAL.Event,start:ICAL.Time,end:ICAL.Time,id:string)=>{
   if(cancelled(event)||cancelledSeries.has(event.uid))return;
   for(const name of ['dtstart','dtend']){const property=event.component.getFirstProperty(name),tzid=property?.getParameter('tzid');if(tzid&&!ICAL.TimezoneService.has(String(tzid)))throw new Error('일정의 시간대 정보를 읽을 수 없습니다. Google 비공개 iCal 주소를 확인해 주세요.');}
   const a=start.toJSDate(),b=end.toJSDate();if(b<=a||b<=from||a>=to)return;
   result.set(id,{id,summary:event.summary||'제목 없는 Google 일정',description:event.description||'',htmlLink:String(event.component.getFirstPropertyValue('url')??''),backgroundColor:googleHex(event.component.getFirstPropertyValue('color')),start:start.isDate?{date:start.toString()}:{dateTime:a.toISOString()},end:end.isDate?{date:end.toString()}:{dateTime:b.toISOString()}});
   if(result.size>5000)throw new Error('이 날짜의 일정이 너무 많습니다.');
  };
  for(const event of events){
   if(!event.uid||!event.startDate||cancelled(event)||cancelledSeries.has(event.uid))continue;
   if(event.isRecurrenceException()){add(event,event.startDate,event.endDate,`${event.uid}::${event.recurrenceId.toString()}`);continue;}
   if(!event.isRecurring()){add(event,event.startDate,event.endDate,event.uid);continue;}
   const iterator=event.iterator();let occurrence:ICAL.Time|null;
   while((occurrence=iterator.next())){
    if(++steps>200000)throw new Error('반복 일정의 계산 범위가 너무 큽니다.');
    const details=event.getOccurrenceDetails(occurrence);
    add(details.item,details.startDate,details.endDate,`${event.uid}::${occurrence.toString()}`);
    if(occurrence.toJSDate()>=to)break;
   }
  }
  return {items:[...result.values()],color:googleHex(root.getFirstPropertyValue('color'))??googleHex(root.getFirstPropertyValue('x-apple-calendar-color'))};
 }catch(cause){if(cause instanceof Error&&cause.message.includes('일정'))throw cause;throw new Error('iCal 일정을 해석하지 못했습니다. Google Calendar의 비공개 iCal 주소를 확인해 주세요.');}
}
