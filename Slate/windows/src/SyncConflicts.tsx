import React,{useEffect,useState} from 'react';
import {syncEngine} from './sync';
import type {SyncConflict} from './syncV4';
import {t as tr} from './i18n';

const labels:Record<string,string>={title:'제목',name:'이름',notes:'메모',sortKey:'정렬',categoryId:'카테고리',sectionId:'섹션',scheduledDate:'예정일',scheduledStartMinute:'시작 시간',scheduledEndMinute:'종료 시간',deadlineDate:'마감일',ddayEnabled:'D-Day',completedAt:'완료 시각',deletedAt:'삭제 시각'};
const display=(value:unknown)=>value===null||value===undefined?'—':typeof value==='boolean'?(value?tr('사용'):tr('사용 안 함')):String(value);
export function SyncConflicts({onResolved}:{onResolved?:()=>Promise<void>}){
  const [items,setItems]=useState<SyncConflict[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let alive=true;const refresh=async()=>{try{const result=await syncEngine.getConflicts();if(alive)setItems(result);}catch{/* The surrounding sync settings already reports unavailable credentials. */}};void refresh();const timer=setInterval(()=>void refresh(),5000);return()=>{alive=false;clearInterval(timer);};},[]);
  const choose=async(item:SyncConflict,choice:'local'|'remote')=>{setBusy(true);setError('');try{await syncEngine.resolveConflict(item,choice);if(onResolved)await onResolved();else await syncEngine.syncOnce();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{try{setItems(await syncEngine.getConflicts());}catch{}setBusy(false);}};
  if(!items.length&&!error)return null;
  return <section className="sync-conflicts" aria-label={tr('기기 간 수정 충돌')}>
    <h3>{tr('기기 간 수정 충돌')} · {items.length}</h3>
    <p>{tr('같은 부분이 두 기기에서 변경되어 양쪽 내용을 보관했습니다. 내용을 확인하고 적용할 변경을 선택하세요.')}</p>
    {items.map(item=>{
      const local=item.candidate as unknown as Record<string,unknown>,remote=item.remote as unknown as Record<string,unknown>;
      const fields=Object.keys(labels).filter(field=>JSON.stringify(local[field])!==JSON.stringify(remote[field]));
      return <details key={`${item.entity}:${item.entityId}`} className="sync-conflict-item">
        <summary>{display((item.local as unknown as Record<string,unknown>).title??(item.local as unknown as Record<string,unknown>).name)}</summary>
        {fields.map(field=><div className="sync-conflict-field" key={field}><strong>{tr(labels[field])}</strong><div><label>{tr('내 변경')}<textarea readOnly rows={field==='notes'?5:2} value={display(local[field])}/></label><label>{tr('다른 기기')}<textarea readOnly rows={field==='notes'?5:2} value={display(remote[field])}/></label></div></div>)}
        <div className="button-row"><button className="primary" disabled={busy} onClick={()=>void choose(item,'local')}>{tr('내 변경 적용')}</button><button className="secondary" disabled={busy} onClick={()=>void choose(item,'remote')}>{tr('다른 기기 변경 사용')}</button></div>
      </details>;
    })}
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section>;
}
