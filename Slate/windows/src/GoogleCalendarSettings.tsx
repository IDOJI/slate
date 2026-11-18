import {t as tr,localeTag} from './i18n';
import {useRef,useState} from 'react';
import {bridge} from './bridge';
import {googleEventUrl,type useGoogleCalendar} from './googleCalendar';

import {isPrivateGoogleIcalUrl} from './icalCalendar';
import {googleCalendarColor} from './googleColors';
import {CalendarSharingSettings} from './CalendarSharingSettings';
import './google-calendar-settings.css';

type CalendarConnection=ReturnType<typeof useGoogleCalendar>;
export function GoogleCalendarSettings({calendar}:{calendar:CalendarConnection}) {
 const [url,setUrl]=useState(''),[name,setName]=useState(''),[working,setWorking]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const active=useRef(false),status=calendar.status,oauth=status?.oauth??(status?.mode==='oauth'?status:undefined),connected=!!status?.connected,busy=working||calendar.busy;
 const accountConnected=!!oauth?.connected&&(status?.mode==='oauth'||status?.mode==='mixed');
 const action=async(work:()=>Promise<unknown>,refresh=true)=>{if(active.current)return;active.current=true;setWorking(true);setError('');setMessage('');try{await work();if(refresh)await calendar.refresh();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{active.current=false;setWorking(false);}};
 const add=()=>action(async()=>{const result=await bridge<{calendarId:string;added:boolean}>('google.connect',{url:url.trim(),name:name.trim(),add:true});await calendar.toggleCalendar(result.calendarId,true);setUrl('');setName('');setMessage(tr(result.added?'캘린더를 추가했습니다.':'이미 연결된 캘린더입니다.'));},false);
 const issue=error||calendar.error||status?.lastError;
 return <section className="settings-section google-calendar-settings" aria-busy={busy}>
  <div className="google-service-card"><div className="google-service-copy"><div className="google-service-title"><h3>Google Calendar</h3><span className={'google-connection-badge '+(issue?'needs-attention':connected?'connected':'' )}>{tr(issue?'동기화 확인 필요':status?.connecting?'승인 대기 중':connected?'연결됨':'연결 안 됨')}</span></div><p>{tr('여러 캘린더를 추가해 함께 표시할 수 있습니다. 일정 수정은 Google Calendar에서 진행해 주세요.')}</p></div></div>
  <CalendarSharingSettings/>
  {connected&&<div className="google-connection-actions"><button className="primary" disabled={busy} onClick={()=>{setError('');void calendar.refreshAll();}}>{tr('지금 동기화')}</button></div>}
  {!!calendar.calendars.length&&<fieldset className="google-connected-calendars"><legend>{tr('연결된 캘린더')}</legend>{calendar.calendars.map(item=>{const ical=item.source==='ical'||item.id.startsWith('ical-'),color=googleCalendarColor(item,{},ical?calendar.calendarColors[item.id]:undefined);return <div className="google-calendar-row" key={item.id}><label><input type="checkbox" checked={calendar.selectedIds.includes(item.id)} disabled={busy} onChange={e=>void calendar.toggleCalendar(item.id,e.target.checked)}/><span><strong>{item.summary}</strong><small>{tr(ical?'비공개 iCal · 읽기 전용':'Google 계정 · 읽기 전용')}</small></span></label>{ical?<><input className="google-calendar-color" type="color" value={color} disabled={busy} aria-label={tr('{0} 표시 색상',item.summary)} title={tr('{0} 표시 색상',item.summary)} onChange={e=>void calendar.setCalendarColor(item.id,e.target.value)}/>{calendar.calendarColors[item.id]&&<button type="button" className="text-button" disabled={busy} aria-label={tr('{0} 기본색 복원',item.summary)} onClick={()=>void calendar.setCalendarColor(item.id,'')}>{tr('기본색')}</button>}<button type="button" className="secondary" disabled={busy} aria-label={tr('{0} 연결 해제',item.summary)} onClick={()=>void action(()=>bridge('google.disconnect',{calendarId:item.id}))}>{tr('연결 해제')}</button></>:<span className="google-event-color-dot" style={{background:color}} aria-hidden="true"/>}</div>;})}<p className="hint">{tr('iCal에 색상이 없으면 캘린더별 기본색을 사용합니다. 표시 색상은 Slate에서만 변경됩니다.')}</p></fieldset>}
  <form className="google-connect-form" onSubmit={e=>{e.preventDefault();if(!busy&&isPrivateGoogleIcalUrl(url))void add();}}>
   <h4>{tr('캘린더 추가')}</h4><label htmlFor="google-calendar-name">{tr('캘린더 이름 (선택)')}</label><input id="google-calendar-name" value={name} onChange={e=>setName(e.target.value)} maxLength={120} disabled={busy} autoComplete="off"/>
   <label htmlFor="google-private-ical">{tr('비공개 iCal 주소')}</label><div className="google-connect-row"><input id="google-private-ical" type="password" aria-label={tr('비공개 iCal 주소')} autoComplete="off" spellCheck={false} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value={url} onChange={e=>setUrl(e.target.value)} disabled={busy}/><button type="submit" className="primary" disabled={busy||!isPrivateGoogleIcalUrl(url)}>{tr(working?'연결 중…':'캘린더 추가')}</button></div>
   {url.trim()&&!isPrivateGoogleIcalUrl(url)&&<p className="google-url-hint">{tr('Google Calendar의 iCal 형식 비공개 주소를 붙여 넣어 주세요. 공유 페이지 주소와 공개 주소는 사용할 수 없습니다.')}</p>}
   <details className="google-ical-help"><summary>{tr('비공개 iCal 주소는 어디서 찾나요?')}</summary><ol><li>{tr('Google Calendar 웹에서 설정을 엽니다.')}</li><li>{tr('내 캘린더의 설정에서 연결할 캘린더를 선택합니다.')}</li><li>{tr('캘린더 통합 → iCal 형식의 비공개 주소를 복사합니다.')}</li><li>{tr('이 입력창에 붙여 넣고 연결을 누릅니다.')}</li></ol><button type="button" className="text-button" onClick={()=>void bridge('shell.openUrl',{url:'https://calendar.google.com/calendar/u/0/r/settings'}).catch(()=>setError(tr('Google Calendar 설정을 열지 못했습니다. 브라우저에서 열어 주세요.')))}>{tr('Google Calendar 설정 열기 ↗')}</button></details>
  </form>
  {message&&<p className="google-connect-result" role="status">{message}</p>}
  <label><input type="checkbox" checked={calendar.autoSync} onChange={e=>calendar.setAutoSync(e.target.checked)} disabled={busy}/>{tr('자동 동기화')}</label><p className="hint">{tr('앱 실행 시 불러옵니다. 자동 동기화를 켜면 앱 활성화 시와 실행 중 {0}분마다 변경사항을 확인합니다.',status?.mode==='ical'?5:1)}</p>
  <details className="google-account-setup" open={accountConnected||oauth?.connecting||oauth?.needsReconnect||undefined}><summary>{tr('읽기 전용 · Google 계정')}</summary><p>{tr('Google 계정이나 비공개 iCal 주소로 일정을 조회합니다.')}</p>
   {accountConnected&&<div className="google-account-card"><strong>{oauth?.accountEmail||'Google Calendar'}</strong><small>{tr('마지막 동기화 · {0}',status?.lastSyncedAt?new Date(status.lastSyncedAt).toLocaleString(localeTag()):tr('아직 없음'))}</small><button className="secondary" disabled={busy} onClick={()=>void action(()=>bridge('google.oauth.disconnect'))}>{tr('Google 계정 연결 해제')}</button></div>}
   {oauth?.configured?<div className="button-row"><button className="primary" disabled={busy||oauth?.connecting} onClick={()=>void action(()=>bridge('google.oauth.connect'))}>{tr(oauth?.needsReconnect?'Google 계정 다시 연결':'Google 계정 연결')}</button>{oauth?.connecting&&<button className="secondary" onClick={()=>void action(()=>bridge('google.oauth.cancel'))}>{tr('연결 취소')}</button>}</div>:<p className="hint">{tr('이 빌드에는 Google 로그인 설정이 없습니다. 위의 비공개 iCal 주소로 연결할 수 있습니다.')}</p>}
   {oauth?.lastError&&<p className="hint">{oauth.lastError}</p>}
   {oauth?.developerSettings&&<details className="google-developer-setup"><summary>{tr('개발자 설정')}</summary><button className="secondary" disabled={busy||oauth?.connecting} onClick={()=>void action(()=>bridge('google.oauth.configure'))}>{tr('Desktop OAuth JSON 가져오기')}</button></details>}
  </details>
  {issue&&<p className="inline-error" role="alert">{issue}</p>}
  <p className="google-security-note">{tr('비공개 주소와 로그인 정보는 이 기기에 암호화하여 보관하며 GitHub에 업로드하지 않습니다.')}</p>
 </section>;
}
export function GoogleCalendarToolbar({calendar}:{calendar:CalendarConnection}) {
 const [error,setError]=useState('');
 const open=()=>{setError('');void bridge('shell.openUrl',{url:googleEventUrl({htmlLink:'',scheduledDate:calendar.date})}).catch(()=>setError(tr('Google Calendar를 열지 못했습니다. 다시 시도해 주세요.')));};
 return <div className="google-calendar-toolbar"><span>Google Calendar · {tr('읽기 전용')}</span>{calendar.status?.connected&&!calendar.status.connecting?<><select aria-label="시간표 Google 캘린더" title={tr('기본 조회 캘린더')} value={calendar.calendarId} onChange={event=>calendar.setCalendarId(event.target.value)} disabled={calendar.busy}>{calendar.calendars.map(item=><option key={item.id} value={item.id}>{item.summary}</option>)}</select><button className="secondary" disabled={calendar.busy} onClick={()=>void calendar.refresh(true)}>{calendar.busy?tr('불러오는 중…'):tr('새로고침')}</button></>:<span>{calendar.status?.connecting?tr('Google 연결을 기다리는 중…'):tr('설정에서 비공개 iCal 주소 또는 Google 계정을 연결하세요.')}</span>}<button className="secondary" onClick={open}>{tr('Google Calendar에서 열기')}</button>{(calendar.error||error)&&<span role="alert" className="inline-error">{calendar.error||error}</span>}</div>;
}
