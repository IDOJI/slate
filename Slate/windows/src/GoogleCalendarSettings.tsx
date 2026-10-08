import {t as tr,localeTag} from './i18n';
import {useState} from 'react';
import {bridge} from './bridge';
import type {useGoogleCalendar} from './googleCalendar';
import {isPrivateGoogleIcalUrl} from './icalCalendar';
import './google-calendar-settings.css';

type CalendarConnection=ReturnType<typeof useGoogleCalendar>;
export function GoogleCalendarSettings({calendar}:{calendar:CalendarConnection}) {
 const [url,setUrl]=useState(''),[editing,setEditing]=useState(false),[operation,setOperation]=useState<'connect'|'sync'|'disconnect'|null>(null),[error,setError]=useState('');
 const status=calendar.status,busy=!!operation||calendar.busy,connected=!!status?.connected,accountMode=status?.mode==='oauth',oauth=status?.oauth??(accountMode?status:undefined);
 const issue=error||calendar.error||status?.lastError||'';
 const valid=isPrivateGoogleIcalUrl(url);
 const action=async(kind:NonNullable<typeof operation>,work:()=>Promise<unknown>)=>{setOperation(kind);setError('');try{await work();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setOperation(null);}};
 const lastSync=status?.lastSyncedAt?new Date(status.lastSyncedAt):null;
 const sameDay=lastSync&&lastSync.toDateString()===new Date().toDateString();
 const syncLabel=lastSync&&Number.isFinite(lastSync.getTime())?lastSync.toLocaleString(localeTag(),{...(sameDay?{}:{month:'numeric',day:'numeric'}),hour:'numeric',minute:'2-digit'}):tr("아직 없음");
 return <section className="settings-section google-calendar-settings" aria-busy={busy}>
  <div className="google-service-card">
   <span className="google-service-icon" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M7 2v4m10-4v4M3 10h18M8 14h1m6 0h1m-8 4h1m6 0h1"/></svg></span>
   <div className="google-service-copy"><div className="google-service-title"><h3>Google Calendar</h3><span className={`google-connection-badge ${connected?(issue?'needs-attention':'connected'):''}`}>{status?.connecting?tr("승인 대기 중"):operation==='connect'?tr("연결 확인 중"):!status?tr("확인 중"):connected?(busy?tr("동기화 중"):issue?tr("동기화 확인 필요"):tr("연결됨")):tr("연결 안 됨")}</span></div><p>{accountMode?tr("Google과 Slate에서 수정한 일정을 양방향으로 반영합니다."):tr("Google Calendar의 고정 일정과 반복 일정을 시간표에 표시합니다. (읽기 전용)")}</p></div>
  </div>
  {connected&&<div className="google-connection-card" aria-label={tr("Google Calendar 연결 상태")} role="status">
   <div className="google-sync-info"><strong>{status?.accountEmail||status?.calendarName||'Google Calendar'}</strong><span>{tr("마지막 동기화 · ")}{syncLabel}</span><small>{accountMode?tr("수정 즉시 저장 · 1분마다 가져오기"):tr("5분마다 자동 동기화")}</small></div>
   <div className="google-connection-actions">{!accountMode&&<button type="button" className="secondary" disabled={busy||editing} onClick={()=>{setEditing(true);setError('');}}>{tr("주소 변경")}</button>}<button type="button" className="primary" disabled={busy} onClick={()=>void action('sync',()=>calendar.refresh(true))}>{operation==='sync'?tr("동기화 중…"):tr("지금 동기화")}</button><button type="button" className="secondary google-disconnect" disabled={busy} onClick={()=>void action('disconnect',async()=>{await bridge('google.disconnect');setUrl('');setEditing(false);await calendar.refresh();})}>{tr("연결 해제")}</button></div>
  </div>}
  {!accountMode&&(!connected||editing)&&<form className="google-connect-form" onSubmit={event=>{event.preventDefault();if(!valid||busy||!status)return;void action('connect',async()=>{await bridge('google.connect',{url:url.trim()});await calendar.refresh();setUrl('');setEditing(false);});}}>
   <label htmlFor="google-private-ical-url">{tr("비공개 iCal 주소")}</label>
   <div className="google-connect-row"><input id="google-private-ical-url" type="password" aria-label={tr("비공개 iCal 주소")} value={url} onChange={event=>setUrl(event.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autoComplete="off" spellCheck={false} disabled={busy} autoFocus={editing} aria-invalid={!!url.trim()&&!valid} aria-describedby="google-ical-help"/><button type="submit" className="primary" disabled={busy||!valid||!status}>{operation==='connect'?tr("연결 중…"):connected?tr("변경"):tr("연결")}</button></div>
   {url.trim()&&!valid&&<p className="google-url-hint">{tr("Google Calendar의 ‘iCal 형식의 비공개 주소’를 입력하세요.")}</p>}
   <details className="google-ical-help" id="google-ical-help"><summary>{tr("비공개 iCal 주소는 어디서 찾나요? ↗")}</summary><ol><li>{tr("Google Calendar 웹에서 설정을 엽니다.")}</li><li>{tr("‘내 캘린더의 설정’에서 사용할 캘린더를 선택합니다.")}</li><li>{tr("‘캘린더 통합’에서 ‘iCal 형식의 비공개 주소’를 복사합니다.")}</li></ol><a href="https://support.google.com/calendar/answer/37648?hl=ko" target="_blank" rel="noopener noreferrer">{tr("Google 공식 안내 ↗")}</a></details>
   {editing&&<button type="button" className="text-button" disabled={busy} onClick={()=>{setUrl('');setEditing(false);setError('');}}>{tr("취소")}</button>}
  </form>}
  <details className="google-account-setup" open={accountMode||undefined}><summary>{tr("양방향 수정 · Google 계정 연결")}</summary>
   <p>{tr("시간표에서 Google 일정의 시간·길이·내용을 바꾸려면 계정의 일정 수정 권한이 필요합니다.")}</p>
   {!oauth?.configured&&<ol><li>{tr("Google Cloud에서 프로젝트를 만들고 Google Calendar API를 사용 설정합니다.")}</li><li>{tr("Google Auth Platform에서 앱을 설정하고, 테스트 단계라면 본인 Google 계정을 테스트 사용자로 추가합니다.")}</li><li>{tr("OAuth 클라이언트 유형을 ‘데스크톱 앱’으로 만들고 JSON을 C:의 폴더에 다운로드합니다.")}</li></ol>}
   <div className="button-row"><button type="button" className="secondary" disabled={busy||status?.connecting} onClick={()=>void action('connect',async()=>{await bridge('google.oauth.configure');await calendar.refresh();})}>{oauth?.configured?tr("앱 연결 설정 변경"):tr("Desktop OAuth JSON 가져오기")}</button><button type="button" className="primary" disabled={busy||!oauth?.configured||status?.connecting} onClick={()=>void action('connect',async()=>{await bridge('google.oauth.connect');setEditing(false);await calendar.refresh();})}>{connected&&accountMode?tr("Google 계정 다시 연결"):tr("Google 계정 연결")}</button></div>
   {status?.connecting&&<button type="button" className="secondary" onClick={()=>void action('connect',async()=>{await bridge('google.oauth.cancel');await calendar.refresh();})}>{tr("연결 취소")}</button>}
   {accountMode&&<button type="button" className="text-button" disabled={busy} onClick={()=>void action('connect',async()=>{await bridge('google.useIcal');await calendar.refresh();})}>{tr("기존 iCal 연결로 돌아가기")}</button>}
   <a href="https://developers.google.com/workspace/calendar/api/quickstart/nodejs?hl=ko" target="_blank" rel="noopener noreferrer">{tr("Google 공식 설정 안내 ↗")}</a>
  </details>
  {issue&&<p className="inline-error" role="alert">{tr(issue)}</p>}
  <p className="google-security-note">{tr("비공개 주소와 Google 연결 정보는 이 기기에 암호화 저장되며 GitHub에 업로드되지 않습니다.")}</p>
 </section>;
}

export function GoogleCalendarToolbar({calendar}:{calendar:CalendarConnection}) {
 return <div className="google-calendar-toolbar"><span>Google Calendar</span>{calendar.status?.connected&&!calendar.status.connecting?<><select aria-label={tr("시간표 Google 캘린더")} value={calendar.calendarId} onChange={event=>calendar.setCalendarId(event.target.value)} disabled={calendar.busy}>{calendar.calendars.map(item=><option key={item.id} value={item.id}>{item.summary}{item.accessRole==='reader'?tr(" · 읽기 전용"):''}</option>)}</select><button type="button" className="secondary" disabled={calendar.busy} onClick={()=>void calendar.refresh(true)}>{calendar.busy?tr("불러오는 중…"):tr("새로고침")}</button></>:<span>{calendar.status?.connecting?tr("Google 연결을 기다리는 중…"):tr("설정에서 비공개 iCal 주소를 연결하세요.")}</span>}{calendar.error&&<span role="alert" className="inline-error">{tr(calendar.error)}</span>}</div>;
}
