import {useRef,useState} from 'react';
import {t as tr} from './i18n';
import type {useGoogleCalendar} from './googleCalendar';

export function GoogleCalendarSyncButton({calendar,inform}:{calendar:ReturnType<typeof useGoogleCalendar>;inform:(message:string)=>void}){
 const active=useRef(false),[state,setState]=useState<'idle'|'syncing'|'done'|'failed'>('idle');
 const connected=!!calendar.status?.connected&&!calendar.status.connecting,syncing=state==='syncing';
 const sync=async()=>{
  if(active.current||!connected||calendar.busy)return;
  active.current=true;setState('syncing');
  try{const ok=await calendar.refreshAll();setState(ok?'done':'failed');inform(tr(ok?'Google 캘린더 전체 동기화를 완료했습니다.':'Google 캘린더 동기화에 실패했습니다. 다시 시도해 주세요.'));}
  catch{setState('failed');inform(tr('Google 캘린더 동기화에 실패했습니다. 다시 시도해 주세요.'));}
  finally{active.current=false;}
 };
 const hint=!connected?tr('Google Calendar를 연결하면 전체 동기화를 사용할 수 있습니다.'):syncing?tr('Google 캘린더 전체 동기화 중…'):state==='failed'?(calendar.error||tr('Google 캘린더 동기화에 실패했습니다. 다시 시도해 주세요.')):state==='done'?tr('Google 캘린더 전체 동기화를 완료했습니다.'):tr('연결된 모든 Google 캘린더의 변경사항을 다시 불러옵니다. 표시 선택은 유지됩니다.');
 return <button type="button" className="icon-button sidebar-google-sync" data-sync-state={state} aria-label={tr('Google 캘린더 전체 동기화')} title={tr('Google 캘린더 전체 동기화')+'\n'+hint} disabled={!connected||calendar.busy||syncing} aria-busy={syncing} onClick={()=>void sync()}>
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 2v4m8-4v4M3 10h18M9 21H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5"/><g className="google-sync-arrows"><path d="M21 17a5 5 0 0 0-9-2m0-3v3h3m-3 4a5 5 0 0 0 9 2m0 3v-3h-3" transform="translate(0 -1)"/></g></svg>
 </button>;
}
