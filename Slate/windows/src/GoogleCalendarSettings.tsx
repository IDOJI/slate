import {t as tr,localeTag} from './i18n';
import {useState} from 'react';
import {bridge} from './bridge';
import {canWriteGoogleCalendar,type useGoogleCalendar} from './googleCalendar';
import {GoogleEventCreate} from './GoogleEventCreate';
import {isPrivateGoogleIcalUrl} from './icalCalendar';
import './google-calendar-settings.css';
type CalendarConnection=ReturnType<typeof useGoogleCalendar>;
export function GoogleCalendarSettings({calendar}:{calendar:CalendarConnection}) {
 const [url,setUrl]=useState(''),[working,setWorking]=useState(false),[error,setError]=useState('');
 const status=calendar.status,oauth=status?.oauth??(status?.mode==='oauth'?status:undefined),connected=!!status?.connected,busy=working||calendar.busy;
 const action=async(work:()=>Promise<unknown>)=>{setWorking(true);setError('');try{await work();await calendar.refresh(true);}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setWorking(false);}};
 const issue=error||calendar.error||status?.lastError;
 return <section className="settings-section google-calendar-settings" aria-busy={busy}>
  <div className="google-service-card"><div className="google-service-copy"><div className="google-service-title"><h3>Google Calendar</h3><span className={`google-connection-badge ${connected?'connected':''}`}>{status?.connecting?'승인 대기 중':connected?'연결됨':'연결 안 됨'}</span></div><p>Mac과 Windows에서 같은 Google 계정의 일정을 조회하고 변경합니다.</p></div></div>
  {connected&&<div className="google-connection-card" role="status"><div className="google-sync-info"><strong>{status?.accountEmail||status?.calendarName||'Google Calendar'}</strong><span>마지막 동기화: {status?.lastSyncedAt?new Date(status.lastSyncedAt).toLocaleString(localeTag()):'아직 없음'}</span><small>{status?.mode==='oauth'?'양방향 연동 · 반복 일정은 조회만 지원':'iCal · 읽기 전용'}</small></div><div className="google-connection-actions"><button className="primary" disabled={busy} onClick={()=>void calendar.refresh(true)}>지금 동기화</button><button className="secondary" disabled={busy} onClick={()=>void action(()=>bridge('google.disconnect'))}>연결 해제</button></div></div>}
  {(!connected||status?.mode!=='oauth'||status?.needsReconnect||status?.connecting)&&<div className="button-row"><button className="primary" disabled={busy||!oauth?.configured||status?.connecting} onClick={()=>void action(()=>bridge('google.oauth.connect'))}>{status?.needsReconnect?'Google 계정 다시 연결':'Google 계정 연결'}</button>{status?.connecting&&<button className="secondary" onClick={()=>void action(()=>bridge('google.oauth.cancel'))}>연결 취소</button>}</div>}
  {!connected&&oauth?.configured&&!status?.connecting&&<p className="hint">브라우저에서 Google 계정을 선택하고 캘린더 접근을 승인하면 연결됩니다.</p>}
  {status&&!oauth?.configured&&<p className="hint" role="status">현재 앱에서 Google 로그인을 사용할 수 없습니다. 로그인 설정을 포함한 앱 업데이트가 필요합니다.</p>}
  {connected&&status?.mode==='oauth'&&<fieldset><legend>표시할 캘린더</legend>{calendar.calendars.map(item=><label key={item.id}><input type="checkbox" checked={calendar.selectedIds.includes(item.id)} disabled={busy} onChange={e=>calendar.toggleCalendar(item.id,e.target.checked)}/>{item.summary}{!canWriteGoogleCalendar(item)&&' · 읽기 전용'}</label>)}</fieldset>}
  <label><input type="checkbox" checked={calendar.autoSync} onChange={e=>calendar.setAutoSync(e.target.checked)} disabled={busy}/>자동 동기화</label><p className="hint">앱 실행 시 불러옵니다. 자동 동기화를 켜면 앱 활성화 시와 실행 중 {status?.mode==='ical'?'5분':'1분'}마다 변경사항을 확인합니다.</p>
  <details className="google-account-setup"><summary>고급 · 읽기 전용 iCal</summary><p>비공개 iCal 주소는 조회만 지원합니다. 연결하면 이 기기의 표시 모드가 iCal로 바뀝니다.</p><form className="google-connect-form" onSubmit={e=>{e.preventDefault();if(isPrivateGoogleIcalUrl(url))void action(async()=>{await bridge('google.connect',{url:url.trim()});setUrl('');});}}><label>비공개 iCal 주소<input type="password" aria-label="비공개 iCal 주소" autoComplete="off" value={url} onChange={e=>setUrl(e.target.value)}/></label><button className="secondary" disabled={busy||!isPrivateGoogleIcalUrl(url)}>읽기 전용 연결</button></form></details>
  {oauth?.developerSettings&&<details className="google-account-setup"><summary>개발자 설정</summary><p>개발용 로그인 설정을 가져옵니다. 배포 앱은 이 설정을 포함해야 합니다.</p><button className="secondary" disabled={busy||status?.connecting} onClick={()=>void action(()=>bridge('google.oauth.configure'))}>Desktop OAuth JSON 가져오기</button></details>}
  {issue&&<p className="inline-error" role="alert">{tr(issue)}</p>}
  <p className="google-security-note">토큰은 이 기기의 보안 저장소에 보관합니다. 오프라인 편집은 지원하지 않으며 다른 기기와 충돌한 일정은 덮어쓰지 않습니다.</p>
 </section>;
}
export function GoogleCalendarToolbar({calendar}:{calendar:CalendarConnection}) {
 const [creating,setCreating]=useState(false);
 return <><div className="google-calendar-toolbar"><span>Google Calendar</span>{calendar.status?.connected&&!calendar.status.connecting?<><select aria-label="시간표 Google 캘린더" title="새 일정을 저장할 기본 캘린더" value={calendar.calendarId} onChange={event=>calendar.setCalendarId(event.target.value)} disabled={calendar.busy}>{calendar.calendars.map(item=><option key={item.id} value={item.id}>{item.summary}{!canWriteGoogleCalendar(item)?' · 읽기 전용':''}</option>)}</select>{calendar.status.mode==='oauth'&&calendar.status.canCreate&&<button className="primary" disabled={calendar.busy||!calendar.calendars.some(canWriteGoogleCalendar)} onClick={()=>setCreating(true)}>Google 일정 추가</button>}<button className="secondary" disabled={calendar.busy} onClick={()=>void calendar.refresh(true)}>{calendar.busy?'불러오는 중…':'새로고침'}</button></>:<span>{calendar.status?.connecting?'Google 연결을 기다리는 중…':'설정에서 Google 계정을 연결하세요.'}</span>}{calendar.error&&<span role="alert" className="inline-error">{tr(calendar.error)}</span>}</div>{creating&&<GoogleEventCreate calendars={calendar.calendars} calendarId={calendar.calendarId} date={calendar.date} onCreate={calendar.create} onClose={()=>setCreating(false)}/>}</>;
}
