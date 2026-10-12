import {useRef,useState} from 'react';
import {t as tr} from './i18n';
import type {GoogleCalendar,GoogleCreate} from './googleCalendar';
import {canWriteGoogleCalendar} from './googleCalendar';
export function GoogleEventCreate({calendars,calendarId,date,onCreate,onClose}:{calendars:GoogleCalendar[];calendarId:string;date:string;onCreate:(draft:GoogleCreate)=>Promise<void>;onClose:()=>void}){
 const [calendar,setCalendar]=useState(calendars.find(c=>c.id===calendarId&&canWriteGoogleCalendar(c))?.id??calendars.find(canWriteGoogleCalendar)?.id??''),[title,setTitle]=useState(''),[notes,setNotes]=useState(''),[day,setDay]=useState(date),[allDay,setAllDay]=useState(false),[start,setStart]=useState('09:00'),[end,setEnd]=useState('09:30'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const identity=useRef(crypto.randomUUID()),form=useRef<HTMLFormElement>(null);
 return <div className="overlay"><form ref={form} className="dialog compact google-event-create" role="dialog" aria-modal="true" aria-label={tr("Google 일정 만들기")} onSubmit={e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');void onCreate({requestId:identity.current,calendarId:calendar,title,notes,date:day,allDay,start,end}).then(onClose).catch(e=>setError(e.message)).finally(()=>setBusy(false));}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&!busy)onClose();if(e.key==='Tab'){const fields=[...form.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')],first=fields[0],last=fields.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}}>
  <div className="dialog-heading"><h2>{tr("Google 일정 만들기")}</h2><button type="button" disabled={busy} onClick={onClose} aria-label={tr("닫기")}>×</button></div>
  <label>{tr("캘린더")}<select aria-label={tr("새 일정 캘린더")} value={calendar} disabled={busy} onChange={e=>setCalendar(e.target.value)}>{calendars.filter(canWriteGoogleCalendar).map(c=><option key={c.id} value={c.id}>{c.summary}</option>)}</select></label>
  <label>{tr("제목")}<input autoFocus required maxLength={500} disabled={busy} value={title} onChange={e=>setTitle(e.target.value)}/></label>
  <label>{tr("날짜")}<input type="date" required disabled={busy} value={day} onChange={e=>setDay(e.target.value)}/></label>
  <label><input type="checkbox" disabled={busy} checked={allDay} onChange={e=>setAllDay(e.target.checked)}/>{tr("종일")}</label>
  {!allDay&&<div className="google-event-times"><label>{tr("시작")}<input type="time" required disabled={busy} value={start} onChange={e=>setStart(e.target.value)}/></label><label>{tr("종료")}<input type="time" required disabled={busy} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}
  <label>{tr("내용")}<textarea maxLength={50000} rows={4} disabled={busy} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
  {error&&<p className="inline-error" role="alert">{tr(error)}</p>}
  <button className="primary full" disabled={busy||!title.trim()}>{busy?tr("Google에 저장 중…"):tr("Google에 생성")}</button>
 </form></div>;
}
