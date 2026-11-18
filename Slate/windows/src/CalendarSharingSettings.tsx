import {useEffect,useRef,useState} from 'react';
import {t as tr,localeTag} from './i18n';
import {syncEngine,type SyncStatus} from './sync';
import type {CalendarSharingStatus} from './calendarSharing';

export function CalendarSharingSettings(){
 const [status,setStatus]=useState<CalendarSharingStatus|null>(null),[account,setAccount]=useState<SyncStatus|null>(null),[busy,setBusy]=useState(false),[input,setInput]=useState(''),[code,setCode]=useState(''),[revealed,setRevealed]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const active=useRef(false),alive=useRef(true);
 const refresh=async()=>{const [shared,remote]=await Promise.all([syncEngine.getCalendarSharingStatus(),syncEngine.getStatus()]);if(alive.current){setStatus(shared);setAccount(remote);}};
 useEffect(()=>{alive.current=true;void refresh().catch(()=>{if(alive.current)setError(tr('캘린더 공유 상태를 확인하지 못했습니다.'));});const changed=()=>void refresh().catch(()=>{});window.addEventListener('slate-calendar-sharing-applied',changed);return()=>{alive.current=false;window.removeEventListener('slate-calendar-sharing-applied',changed);};},[]);
 const action=async(work:()=>Promise<unknown>)=>{if(active.current)return;active.current=true;setBusy(true);setError('');setMessage('');try{await work();}catch(cause){if(alive.current)setError(cause instanceof Error?cause.message:String(cause));}finally{await refresh().catch(()=>{});active.current=false;if(alive.current)setBusy(false);}};
 const showCode=async()=>{const value=await syncEngine.calendarSharingCode();if(alive.current)setCode(value);};
 const start=()=>action(async()=>{await syncEngine.enableCalendarSharing();await showCode();if(alive.current)setMessage(tr('캘린더 공유를 켰습니다. 다른 기기에서 연결코드를 한 번 입력해 주세요.'));});
 const join=()=>action(async()=>{await syncEngine.enableCalendarSharing(input);if(alive.current){setInput('');setMessage(tr('캘린더 설정을 이어 쓰도록 연결했습니다.'));}});
 const signedIn=!!account?.authenticated&&!account.secureStorageBlocked;
 return <section className="google-sharing-card" aria-label={tr('기기 간 캘린더 공유')} aria-busy={busy}>
  <div className="google-service-title"><h4>{tr('기기 간 캘린더 공유')}</h4><span className={'google-connection-badge '+(status?.enabled?'connected':'')}>{tr(status?.enabled?'공유 중':'이 기기에만 저장')}</span></div>
  <p className="hint">{tr('한 번 연결한 캘린더와 표시 여부·색상을 다른 기기에서도 이어 씁니다. 비공개 주소는 암호화해서 전달하며 Google 로그인 정보와 일정 내용은 공유하지 않습니다.')}</p>
  <p className="hint">{tr('공유를 켜면 캘린더 추가·연결 해제·표시 여부·색상 변경이 연결한 기기에도 반영됩니다.')}</p>
  {status?.supported===false?<p className="hint">{tr('이 기기의 Slate를 업데이트해야 캘린더 공유를 사용할 수 있습니다.')}</p>:!signedIn?<p className="hint">{tr('먼저 설정 → 동기화에서 같은 Slate 계정으로 로그인해 주세요.')}</p>:status?.enabled?<>
   <div className="button-row"><button type="button" className="primary" disabled={busy} onClick={()=>void action(()=>syncEngine.syncCalendarSharing())}>{tr('설정 지금 동기화')}</button><button type="button" className="secondary" disabled={busy} onClick={()=>void action(showCode)}>{tr('다른 기기용 연결코드')}</button><button type="button" className="text-button" disabled={busy} onClick={()=>void action(()=>syncEngine.pauseCalendarSharing())}>{tr('이 기기에서 공유 중지')}</button></div>
   <p className="hint">{tr('앱 실행 중 자동으로 설정을 동기화합니다. Google 계정 승인은 각 기기에서 한 번 필요합니다.')}{status.lastSyncedAt&&<><br/>{tr('최근 동기화: ')}{new Date(status.lastSyncedAt).toLocaleString(localeTag())}</>}</p>
  </>:status?.paired?<button type="button" className="primary" disabled={busy} onClick={()=>void action(async()=>{const saved=await syncEngine.calendarSharingCode();await syncEngine.enableCalendarSharing(saved);})}>{tr('이 기기에서 공유 재개')}</button>:<>
   <button type="button" className="primary" disabled={busy||!status} onClick={()=>void start()}>{tr('이 기기에서 공유 시작')}</button>
   <form className="google-sharing-join" onSubmit={e=>{e.preventDefault();if(input.trim()&&!busy)void join();}}><label htmlFor="calendar-sharing-code">{tr('다른 기기의 연결코드')}</label><div className="google-connect-row"><input id="calendar-sharing-code" aria-label={tr('다른 기기의 연결코드')} type="password" autoComplete="off" spellCheck={false} value={input} maxLength={80} disabled={busy} onChange={e=>setInput(e.target.value)}/><button type="submit" className="secondary" disabled={busy||!input.trim()}>{tr('연결코드로 이어 쓰기')}</button></div></form>
  </>}
  {!!code&&<div className="google-sharing-code"><label htmlFor="calendar-sharing-export">{tr('다른 기기용 연결코드')}</label><div className="google-connect-row"><input id="calendar-sharing-export" aria-label={tr('다른 기기용 연결코드')} type={revealed?'text':'password'} value={code} readOnly autoComplete="off" spellCheck={false}/><button type="button" className="secondary" onClick={()=>setRevealed(value=>!value)}>{tr(revealed?'숨기기':'보기')}</button><button type="button" className="secondary" onClick={()=>void navigator.clipboard.writeText(code).then(()=>{if(alive.current)setMessage(tr('연결코드를 복사했습니다.'));}).catch(()=>setError(tr('코드를 선택한 뒤 복사해 주세요.')))}>{tr('복사')}</button></div><p className="hint">{tr('다른 기기에서 같은 Slate 계정으로 로그인한 뒤 이 코드를 한 번 입력하세요. 코드는 비공개 주소를 복원할 수 있으므로 다른 사람에게 공유하지 마세요.')}</p></div>}
  {message&&<p role="status" className="google-connect-result">{message}</p>}{(error||status?.lastError)&&<p className="inline-error" role="alert">{tr(error||status?.lastError||'')}</p>}
 </section>;
}
