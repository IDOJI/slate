import {useEffect,useState} from 'react';
import {bridge} from './bridge';
import type {GoogleStatus,useGoogleCalendar} from './googleCalendar';

export function GoogleCalendarSettings({onChanged}:{onChanged?:()=>void}) {
 const [status,setStatus]=useState<GoogleStatus|null>(null),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const refresh=async()=>{const next=await bridge<GoogleStatus>('google.status');setStatus(next);};
 useEffect(()=>{let alive=true;void bridge<GoogleStatus>('google.status').then(next=>{if(alive)setStatus(next);}).catch(cause=>{if(alive)setError(cause instanceof Error?cause.message:String(cause));});return()=>{alive=false;};},[]);
 const action=async(work:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await work();await refresh();onChanged?.();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setBusy(false);}};
 return <section className="settings-section google-calendar-settings"><h3>Google Calendar</h3>
  <p className="hint">Google Calendar의 반복 일정과 고정 일정을 시간표에 표시합니다. 읽기 전용이며 Google 일정을 변경하거나 삭제하지 않습니다.</p>
  <label>비공개 iCal 주소<input type="password" aria-label="비공개 iCal 주소" value={url} onChange={event=>setUrl(event.target.value)} placeholder={status?.connected?'연결됨 · 주소를 바꿀 때만 입력':'https://calendar.google.com/calendar/ical/…/basic.ics'} autoComplete="off" spellCheck={false} disabled={busy}/></label>
  <p className="hint">Google Calendar 웹 → 설정 → 내 캘린더의 설정 → 사용할 캘린더 → 캘린더 통합 → ‘iCal 형식의 비공개 주소’를 복사하세요. Google Cloud 설정이나 로그인은 필요하지 않습니다.</p>
  <div className="button-row"><button type="button" className="primary" disabled={busy||!url.trim()} onClick={()=>void action(async()=>{await bridge('google.connect',{url});setUrl('');})}>{busy?'연결 중…':status?.connected?'주소 변경 · 연결':'연결'}</button>
  {status?.connected&&<><button type="button" className="secondary" disabled={busy} onClick={()=>void action(()=>bridge('google.events',{force:true}))}>새로고침</button><button type="button" className="secondary" disabled={busy} onClick={()=>void action(()=>bridge('google.disconnect'))}>연결 해제</button></>}</div>
  {status?.connected&&<><p className="signed-in">✓ {status.calendarName||'Google Calendar'} 연결됨</p><p className="hint">마지막 가져오기: {status.lastSyncedAt?new Date(status.lastSyncedAt).toLocaleString('ko-KR'):'아직 없음'} · 5분마다 확인</p></>}
  {(error||status?.lastError)&&<p className="inline-error" role="alert">{error||status?.lastError}</p>}
  <p className="hint">비공개 주소는 이 기기의 보안 저장소에 암호화해 저장됩니다. GitHub와 할 일 동기화 서버에는 보내지 않습니다. 다른 컴퓨터에서는 주소를 다시 연결하세요. Google의 iCal 제공 시점에 따라 변경 사항이 늦게 보일 수 있습니다.</p>
 </section>;
}

export function GoogleCalendarToolbar({calendar}:{calendar:ReturnType<typeof useGoogleCalendar>}) {
  return <div className="google-calendar-toolbar"><span>Google Calendar</span>{calendar.status?.connected&&!calendar.status.connecting?<><select aria-label="시간표 Google 캘린더" value={calendar.calendarId} onChange={event=>calendar.setCalendarId(event.target.value)} disabled={calendar.busy}>{calendar.calendars.map(item=><option key={item.id} value={item.id}>{item.summary}{item.accessRole==='reader'?' · 읽기 전용':''}</option>)}</select><button type="button" className="secondary" disabled={calendar.busy} onClick={()=>void calendar.refresh(true)}>{calendar.busy?'불러오는 중…':'새로고침'}</button></>:<span>{calendar.status?.connecting?'Google 연결을 기다리는 중…':'설정에서 비공개 iCal 주소를 연결하세요.'}</span>}{calendar.error&&<span role="alert" className="inline-error">{calendar.error}</span>}</div>;
}
