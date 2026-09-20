import {useEffect,useState} from 'react';
import {bridge} from './bridge';
import type {GoogleStatus,useGoogleCalendar} from './googleCalendar';

export function GoogleCalendarSettings({onChanged}:{onChanged?:()=>void}) {
  const [status,setStatus]=useState<GoogleStatus|null>(null),[clientId,setClientId]=useState(''),[secret,setSecret]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const refresh=async()=>{const next=await bridge<GoogleStatus>('google.status');setStatus(next);setClientId(next.clientId);return next;};
  useEffect(()=>{let alive=true;void bridge<GoogleStatus>('google.status').then(next=>{if(alive){setStatus(next);setClientId(next.clientId);}}).catch(cause=>{if(alive)setError(String(cause));});return()=>{alive=false;};},[]);
  useEffect(()=>{if(!status?.connecting)return;const timer=setInterval(()=>void refresh().then(next=>{if(!next.connecting)onChanged?.();}).catch(()=>{}),1500);return()=>clearInterval(timer);},[status?.connecting,onChanged]);
  const action=async(work:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await work();await refresh();onChanged?.();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setBusy(false);}};
  return <section className="settings-section google-calendar-settings"><h3>Google Calendar</h3>
    <p className="hint">내 Google 일정과 Slate 시간표를 함께 봅니다. 가져오기·보내기는 선택한 항목에만 적용됩니다.</p>
    <label>데스크톱 OAuth 클라이언트 ID<input aria-label="Google OAuth 클라이언트 ID" value={clientId} onChange={event=>setClientId(event.target.value)} placeholder="…apps.googleusercontent.com" autoComplete="off" disabled={busy||status?.connecting}/></label>
    <label>클라이언트 보안 비밀번호<input type="password" aria-label="Google OAuth 클라이언트 보안 비밀번호" value={secret} onChange={event=>setSecret(event.target.value)} placeholder={status?.hasClientSecret?'저장됨 · 변경할 때만 입력':'OAuth JSON의 client_secret (있는 경우)'} autoComplete="off" disabled={busy||status?.connecting}/></label>
    <p className="hint">Google Cloud에서 Calendar API를 사용 설정하고 OAuth 클라이언트를 ‘데스크톱 앱’으로 만듭니다. 테스트 모드라면 사용할 Google 계정을 테스트 사용자에 추가하세요.</p>
    <div className="button-row"><button type="button" className="secondary" disabled={busy||status?.connecting||!clientId.trim()} onClick={()=>void action(async()=>{await bridge('google.configure',{clientId,clientSecret:secret});setSecret('');})}>Google 설정 저장</button>
      {status?.connecting?<button type="button" className="secondary" disabled={busy} onClick={()=>void action(()=>bridge('google.cancel'))}>연결 취소</button>:<button type="button" className="primary" disabled={busy||!status?.configured} onClick={()=>void action(()=>bridge('google.connect'))}>{status?.connected?'Google 다시 연결':'Google 계정 연결'}</button>}
      {status?.connected&&<button type="button" className="secondary" disabled={busy||status.connecting} onClick={()=>void action(()=>bridge('google.disconnect'))}>연결 해제 · Google 권한 철회</button>}
    </div>
    {status?.connecting&&<p className="hint" role="status">기본 브라우저에서 Google 계정과 접근 권한을 확인해 주세요. 승인이 끝나면 이 앱으로 돌아오세요.</p>}
    {status?.connected&&!status.connecting&&<p className="signed-in">Google Calendar 연결됨</p>}
    {(error||status?.lastError)&&<p className="inline-error" role="alert">{error||status?.lastError}</p>}
    <p className="hint">일정 목록 읽기와 일정 쓰기 권한을 요청합니다. 로그인 토큰은 Windows 계정 암호화로 이 기기에 저장합니다. 연결 해제는 로컬 토큰을 비우고 Google 권한 철회를 요청하며, 이미 가져온 할 일과 Google 일정은 유지합니다.</p>
  </section>;
}

export function GoogleCalendarToolbar({calendar}:{calendar:ReturnType<typeof useGoogleCalendar>}) {
  return <div className="google-calendar-toolbar"><span>Google Calendar</span>{calendar.status?.connected&&!calendar.status.connecting?<><select aria-label="시간표 Google 캘린더" value={calendar.calendarId} onChange={event=>calendar.setCalendarId(event.target.value)} disabled={calendar.busy}>{calendar.calendars.map(item=><option key={item.id} value={item.id}>{item.summary}{item.accessRole==='reader'?' · 읽기 전용':''}</option>)}</select><button type="button" className="secondary" disabled={calendar.busy} onClick={()=>void calendar.refresh()}>{calendar.busy?'불러오는 중…':'새로고침'}</button></>:<span>{calendar.status?.connecting?'Google 연결을 기다리는 중…':'설정에서 계정을 연결하세요.'}</span>}{calendar.error&&<span role="alert" className="inline-error">{calendar.error}</span>}</div>;
}
