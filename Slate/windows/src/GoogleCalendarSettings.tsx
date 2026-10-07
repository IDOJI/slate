import {useEffect,useState} from 'react';
import {bridge} from './bridge';
import type {GoogleStatus,GoogleCalendar,useGoogleCalendar} from './googleCalendar';

export function GoogleCalendarSettings({onChanged}:{onChanged?:()=>void}) {
  const [status,setStatus]=useState<GoogleStatus|null>(null),[calendars,setCalendars]=useState<GoogleCalendar[]>([]),[calendarId,setCalendarId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let alive=true;void bridge<GoogleStatus>('google.status').then(next=>{if(alive)setStatus(next);}).catch(cause=>{if(alive)setError(String(cause));});return()=>{alive=false;};},[]);
  useEffect(()=>{if(!status?.connected||status.connecting){setCalendars([]);return;}let alive=true;
    void Promise.all([bridge<{items:GoogleCalendar[]}>('google.calendars'),bridge<string|null>('settings.get',{key:'google.calendarId'})]).then(([result,saved])=>{if(!alive)return;const list=result.items.filter(item=>item.id&&item.accessRole!=='freeBusyReader');setCalendars(list);setCalendarId(list.find(c=>c.id===saved)?.id??list.find(c=>c.primary)?.id??list[0]?.id??'');}).catch(cause=>{if(alive)setError(cause instanceof Error?cause.message:String(cause));});return()=>{alive=false;};},[status?.connected,status?.connecting]);
  const refresh=async()=>{const next=await bridge<GoogleStatus>('google.status');setStatus(next);return next;};
  useEffect(()=>{if(!status?.connecting)return;const timer=setInterval(()=>void refresh().then(next=>{if(!next.connecting)onChanged?.();}).catch(()=>{}),1500);return()=>clearInterval(timer);},[status?.connecting,onChanged]);
  const action=async(work:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await work();await refresh();onChanged?.();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setBusy(false);}};
  return <section className="settings-section google-calendar-settings"><h3>Google Calendar</h3>
    <p className="hint">고정 일정과 반복 일정을 타임테이블에 표시합니다.<br/>Google Calendar 일정은 읽기 전용으로 가져옵니다. Slate에서 Google 일정을 변경하거나 삭제하지 않습니다.</p>
    {status?.connected&&!status.connecting&&<><p className="signed-in">{status.accountEmail||'Google 계정'} · 연결됨 ✓</p><label>캘린더 선택<select aria-label="Google 캘린더 선택" value={calendarId} disabled={busy||!calendars.length} onChange={event=>{const id=event.target.value;void action(async()=>{await bridge('settings.set',{key:'google.calendarId',value:id});setCalendarId(id);});}}>{calendars.map(item=><option key={item.id} value={item.id}>{item.summary}</option>)}</select></label></>}
    {!status?.configured&&status&&<p className="hint" role="status">이 버전에는 Google 계정 연결 설정이 아직 준비되지 않았습니다. 연결 설정이 포함된 앱으로 업데이트하면 사용할 수 있습니다.</p>}
    {status?.needsReconnect&&<p className="hint">읽기 전용 권한을 적용하려면 Google 계정을 다시 연결해 주세요.</p>}
    <div className="button-row">
      {status?.connecting?<button type="button" className="secondary" disabled={busy} onClick={()=>void action(()=>bridge('google.cancel'))}>연결 취소</button>:<button type="button" className="primary" disabled={busy||!status?.configured} onClick={()=>void action(()=>bridge('google.connect'))}>{status?.connected||status?.needsReconnect?'Google 계정 다시 연결':'G · Google 계정 연결'}</button>}
      {(status?.connected||status?.needsReconnect)&&<button type="button" className="secondary" disabled={busy||status.connecting} onClick={()=>void action(()=>bridge('google.disconnect'))}>연결 해제</button>}
    </div>
    {status?.connecting&&<p className="hint" role="status">기본 브라우저에서 Google 계정과 접근 권한을 확인해 주세요. 승인이 끝나면 이 앱으로 돌아오세요.</p>}
    {(error||status?.lastError)&&<p className="inline-error" role="alert">{error||status?.lastError}</p>}
    <p className="hint">로그인 정보는 이 기기의 안전한 시스템 보안 저장소에 저장됩니다. 연결 해제 시 Google 접근 권한 철회도 요청합니다.</p>
  </section>;
}

export function GoogleCalendarToolbar({calendar}:{calendar:ReturnType<typeof useGoogleCalendar>}) {
  return <div className="google-calendar-toolbar"><span>Google Calendar</span>{calendar.status?.connected&&!calendar.status.connecting?<><select aria-label="시간표 Google 캘린더" value={calendar.calendarId} onChange={event=>calendar.setCalendarId(event.target.value)} disabled={calendar.busy}>{calendar.calendars.map(item=><option key={item.id} value={item.id}>{item.summary}{item.accessRole==='reader'?' · 읽기 전용':''}</option>)}</select><button type="button" className="secondary" disabled={calendar.busy} onClick={()=>void calendar.refresh()}>{calendar.busy?'불러오는 중…':'새로고침'}</button></>:<span>{calendar.status?.connecting?'Google 연결을 기다리는 중…':'설정에서 계정을 연결하세요.'}</span>}{calendar.error&&<span role="alert" className="inline-error">{calendar.error}</span>}</div>;
}
