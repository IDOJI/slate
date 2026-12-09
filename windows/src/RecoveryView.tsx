import {useState} from 'react';
import {recoveryItems,planRecovery,type RecoveryItem} from './recovery';
import {t as tr,localeTag} from './i18n';
import type {Snapshot} from './types';
import './recovery.css';

export function RecoveryView({data,busy,onRestore}:{data:Snapshot;busy:boolean;onRestore:(item:RecoveryItem)=>void}){
  const [query,setQuery]=useState(''),items=recoveryItems(data,query);
  return <section className="recovery-view" aria-label={tr('복구함')}>
    <p className="hint">{tr('실수로 삭제·완료하거나 D-Day에서 뺀 항목을 복원합니다. 앱을 종료해도 보관되며 자동 삭제하지 않습니다.')}</p>
    <input className="recovery-search" aria-label={tr('복구함 검색')} placeholder={tr('제목이나 프로젝트로 검색')} value={query} onChange={e=>setQuery(e.target.value)}/>
    {!items.length?<div className="empty-state"><h2>{tr('복구할 항목이 없어요')}</h2><p>{tr('앞으로 목록에서 제거한 항목은 여기에 보관됩니다. 기존 삭제 항목도 표시됩니다.')}</p></div>:<ul className="recovery-list">{items.map(item=>{
      const e=item.event;let warning='';try{planRecovery(data,item);}catch(error){warning=error instanceof Error?error.message:String(error);}
      return <li key={item.id} className="recovery-card"><div className="recovery-copy"><strong>{e.title}</strong><small>{tr(e.reason==='dday'?'D-Day 해제':e.reason==='completed'?'완료 처리':'삭제된 항목')} · {e.categoryName}{e.sectionName&&` / ${e.sectionName}`}</small><small>{new Date(e.occurredAt).toLocaleString(localeTag())}{e.before.deadlineDate&&` · ${tr('마감일')} ${e.before.deadlineDate}`}</small>{warning&&<p role="status">{tr(warning)}</p>}</div><button className="secondary" aria-label={tr('{0} 복원',e.title)} disabled={busy||!!warning} onClick={()=>onRestore(item)}>{tr('복원하기')}</button></li>;
    })}</ul>}
  </section>;
}
