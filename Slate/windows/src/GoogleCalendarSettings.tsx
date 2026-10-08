import {useState} from 'react';
import {bridge} from './bridge';
import type {useGoogleCalendar} from './googleCalendar';
import {isPrivateGoogleIcalUrl} from './icalCalendar';
import './google-calendar-settings.css';

type CalendarConnection=ReturnType<typeof useGoogleCalendar>;
export function GoogleCalendarSettings({calendar}:{calendar:CalendarConnection}) {
 const [url,setUrl]=useState(''),[editing,setEditing]=useState(false),[operation,setOperation]=useState<'connect'|'sync'|'disconnect'|null>(null),[error,setError]=useState('');
 const status=calendar.status,busy=!!operation||calendar.busy,connected=!!status?.connected;
 const issue=error||calendar.error||status?.lastError||'';
 const valid=isPrivateGoogleIcalUrl(url);
 const action=async(kind:NonNullable<typeof operation>,work:()=>Promise<unknown>)=>{setOperation(kind);setError('');try{await work();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setOperation(null);}};
 const lastSync=status?.lastSyncedAt?new Date(status.lastSyncedAt):null;
 const sameDay=lastSync&&lastSync.toDateString()===new Date().toDateString();
 const syncLabel=lastSync&&Number.isFinite(lastSync.getTime())?lastSync.toLocaleString('ko-KR',{...(sameDay?{}:{month:'numeric',day:'numeric'}),hour:'numeric',minute:'2-digit'}):'아직 없음';
 return <section className="settings-section google-calendar-settings" aria-busy={busy}>
  <div className="google-service-card">
   <span className="google-service-icon" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M7 2v4m10-4v4M3 10h18M8 14h1m6 0h1m-8 4h1m6 0h1"/></svg></span>
   <div className="google-service-copy"><div className="google-service-title"><h3>Google Calendar</h3><span className={`google-connection-badge ${connected?(issue?'needs-attention':'connected'):''}`}>{operation==='connect'?'연결 확인 중':!status?'확인 중':connected?(busy?'동기화 중':issue?'동기화 확인 필요':'연결됨'):'연결 안 됨'}</span></div><p>Google Calendar의 고정 일정과 반복 일정을 시간표에 표시합니다. (읽기 전용)</p></div>
  </div>
  {connected&&<div className="google-connection-card" aria-label="Google Calendar 연결 상태" role="status">
   <div className="google-sync-info"><strong>{status?.calendarName||'Google Calendar'}</strong><span>마지막 동기화 · {syncLabel}</span><small>5분마다 자동 동기화</small></div>
   <div className="google-connection-actions"><button type="button" className="secondary" disabled={busy||editing} onClick={()=>{setEditing(true);setError('');}}>주소 변경</button><button type="button" className="primary" disabled={busy} onClick={()=>void action('sync',()=>calendar.refresh(true))}>{operation==='sync'?'동기화 중…':'지금 동기화'}</button><button type="button" className="secondary google-disconnect" disabled={busy} onClick={()=>void action('disconnect',async()=>{await bridge('google.disconnect');setUrl('');setEditing(false);await calendar.refresh();})}>연결 해제</button></div>
  </div>}
  {(!connected||editing)&&<form className="google-connect-form" onSubmit={event=>{event.preventDefault();if(!valid||busy||!status)return;void action('connect',async()=>{await bridge('google.connect',{url:url.trim()});await calendar.refresh();setUrl('');setEditing(false);});}}>
   <label htmlFor="google-private-ical-url">비공개 iCal 주소</label>
   <div className="google-connect-row"><input id="google-private-ical-url" type="password" aria-label="비공개 iCal 주소" value={url} onChange={event=>setUrl(event.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autoComplete="off" spellCheck={false} disabled={busy} autoFocus={editing} aria-invalid={!!url.trim()&&!valid} aria-describedby="google-ical-help"/><button type="submit" className="primary" disabled={busy||!valid||!status}>{operation==='connect'?'연결 중…':connected?'변경':'연결'}</button></div>
   {url.trim()&&!valid&&<p className="google-url-hint">Google Calendar의 ‘iCal 형식의 비공개 주소’를 입력하세요.</p>}
   <details className="google-ical-help" id="google-ical-help"><summary>비공개 iCal 주소는 어디서 찾나요? ↗</summary><ol><li>Google Calendar 웹에서 설정을 엽니다.</li><li>‘내 캘린더의 설정’에서 사용할 캘린더를 선택합니다.</li><li>‘캘린더 통합’에서 ‘iCal 형식의 비공개 주소’를 복사합니다.</li></ol><a href="https://support.google.com/calendar/answer/37648?hl=ko" target="_blank" rel="noopener noreferrer">Google 공식 안내 ↗</a></details>
   {editing&&<button type="button" className="text-button" disabled={busy} onClick={()=>{setUrl('');setEditing(false);setError('');}}>취소</button>}
  </form>}
  {issue&&<p className="inline-error" role="alert">{issue}</p>}
  <p className="google-security-note">비공개 주소는 이 기기에만 저장되며 GitHub에 업로드되지 않습니다.</p>
 </section>;
}

export function GoogleCalendarToolbar({calendar}:{calendar:CalendarConnection}) {
 return <div className="google-calendar-toolbar"><span>Google Calendar</span>{calendar.status?.connected&&!calendar.status.connecting?<><select aria-label="시간표 Google 캘린더" value={calendar.calendarId} onChange={event=>calendar.setCalendarId(event.target.value)} disabled={calendar.busy}>{calendar.calendars.map(item=><option key={item.id} value={item.id}>{item.summary}{item.accessRole==='reader'?' · 읽기 전용':''}</option>)}</select><button type="button" className="secondary" disabled={calendar.busy} onClick={()=>void calendar.refresh(true)}>{calendar.busy?'불러오는 중…':'새로고침'}</button></>:<span>{calendar.status?.connecting?'Google 연결을 기다리는 중…':'설정에서 비공개 iCal 주소를 연결하세요.'}</span>}{calendar.error&&<span role="alert" className="inline-error">{calendar.error}</span>}</div>;
}
