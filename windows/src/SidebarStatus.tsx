import {useEffect,useState} from 'react';
import {t as tr} from './i18n';

type Remote={authenticated:boolean;busy:boolean;pendingCount:number;lastError:string|null;secureStorageBlocked?:boolean;conflictCount?:number};
type Props={remote:Remote|null;pending:number;error:string;loading:boolean;uncertain:boolean};
export function SidebarStatus({remote,pending,error,loading,uncertain}:Props){
 const [online,setOnline]=useState(()=>typeof navigator==='undefined'||navigator.onLine!==false);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine!==false);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
 const localState=error?'error':loading||pending>0||uncertain?'pending':'ready';
 const remoteState=!online||remote?.secureStorageBlocked||remote?.lastError||remote?.conflictCount||remote&&!remote.authenticated?'error':!remote||remote.busy||remote.pendingCount>0?'pending':'ready';
 const localLabel=tr('로컬 저장')+' · '+tr(localState==='error'?'저장 실패':localState==='pending'?'저장 중…':'로컬 저장됨');
 const remoteLabel=tr('온라인 동기화')+' · '+tr(remote?.secureStorageBlocked?'동기화 일시 중지':!online||remote&&!remote.authenticated?'동기화 연결 안 됨':remote?.lastError?'동기화 확인 필요':!remote?'동기화 상태를 확인하는 중입니다.':remote.busy?'동기화 중':remote.pendingCount>0?'동기화 대기 중':'동기화 연결됨');
 return <div className="sidebar-status-lights">{([{kind:'sync',state:remoteState,label:remoteLabel},{kind:'local',state:localState,label:localLabel}]).map(item=><span key={item.kind} className="sidebar-state-light" data-status-kind={item.kind} data-state={item.state} role="status" aria-label={item.label} title={item.label} data-tooltip={item.label} tabIndex={0}><span className="sidebar-state-dot" aria-hidden="true"/></span>)}</div>;
}
