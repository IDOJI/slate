import {isLegacyProject} from './projectLifecycle';
import {useEffect,useRef,useState} from 'react';
import {bridge} from './bridge';
import {t as tr,localeTag} from './i18n';
import {V2Dialog} from './V2Dialog';
import {SearchableOrganizationField} from './SearchableOrganizationField';
import {activityEvents,activityText,filterActivity,loadActivity,type ActivityRow} from './activityModel';
import {regularData} from './routines';
import type {Snapshot} from './types';
import './activity-history.css';

export function ActivityHistory({data,areaId='all',localJournal=true,onClose}:{data:Snapshot;areaId?:string;localJournal?:boolean;onClose:()=>void}){
 const [rows,setRows]=useState<ActivityRow[]>([]),[snapshot,setSnapshot]=useState(data),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [area,setArea]=useState(areaId),[query,setQuery]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[limit,setLimit]=useState(100),[textOpen,setTextOpen]=useState(false),[reload,setReload]=useState(0);
 const revision=useRef(0),latest=useRef(data);latest.current=data;
 useEffect(()=>{let cancelled=false;const id=++revision.current;setLoading(true);setError('');setSnapshot(latest.current);setRows([]);setLimit(100);void (localJournal?loadActivity(args=>bridge('activity.page',args),()=>cancelled):Promise.resolve([])).then(value=>{if(!cancelled&&id===revision.current)setRows(value);}).catch(()=>{if(!cancelled)setError(tr('활동 기록을 불러오지 못했습니다. 다시 시도해 주세요.'));}).finally(()=>{if(!cancelled)setLoading(false);});return()=>{cancelled=true;};},[reload,localJournal]);
 const hidden=new Set(snapshot.categories.filter(isLegacyProject).map(row=>row.id)),legacyContext=hidden.has(areaId);
 const events=activityEvents(rows,snapshot).filter(event=>legacyContext||event.areaIds.some(id=>!hidden.has(id))),filtered=filterActivity(events,{area,query,from,to}),text=activityText(filtered,tr,at=>new Date(at).toLocaleString(localeTag(),{hour12:false}));
 const areas=new Map(regularData(snapshot).categories.filter(c=>!hidden.has(c.id)||c.id===areaId).map(c=>[c.id,c.name]));for(const event of events)for(const id of event.areaIds)if(!areas.has(id)&&(!hidden.has(id)||id===areaId))areas.set(id,id);
 const unavailable=loading||busy||!!error||!filtered.length||from!==''&&to!==''&&from>to;
 const reset=()=>{setLimit(100);setMessage('');};
 async function output(copy:boolean){if(unavailable)return;setBusy(true);setMessage('');try{if(copy){await bridge('activity.copy',{text});setMessage(tr('복사했습니다.'));}else{const result=await bridge<{path:string}>('activity.export',{text});setMessage(tr('텍스트 저장: {0}',result.path));}}catch{setMessage(tr('기록을 내보내지 못했습니다. 다시 시도해 주세요.'));}finally{setBusy(false);}}
 return <V2Dialog title={tr('활동 기록')} className="activity-history" onClose={onClose} busy={busy}>
  <div className="activity-filters"><label>{tr('영역')}<SearchableOrganizationField label={tr('기록 영역')} placeholder={tr('영역 검색…')} value={area} options={[{value:'all',label:tr('전체')},...[...areas].sort((a,b)=>a[1].localeCompare(b[1],localeTag(),{numeric:true})).map(([value,label])=>({value,label}))]} busy={busy} onSelect={value=>{setArea(value);reset();}}/></label><label>{tr('시작일')}<input type="date" aria-label={tr('기록 시작일')} value={from} onChange={e=>{setFrom(e.target.value);reset();}}/></label><label>{tr('종료일')}<input type="date" aria-label={tr('기록 종료일')} value={to} onChange={e=>{setTo(e.target.value);reset();}}/></label><input type="search" aria-label={tr('활동 기록 검색')} placeholder={tr('할 일 검색')} value={query} onChange={e=>{setQuery(e.target.value);reset();}}/></div>
  <div className="activity-actions"><span>{loading?tr('기록을 불러오는 중…'):tr('{0}개 기록',filtered.length)}</span><button className="text-button" disabled={loading||busy} onClick={()=>setReload(n=>n+1)}>{tr('새로고침')}</button><button className="text-button" aria-expanded={textOpen} disabled={loading||!!error} onClick={()=>setTextOpen(!textOpen)}>{tr('텍스트 보기')}</button>{localJournal&&<><button className="secondary" disabled={unavailable} onClick={()=>void output(true)}>{tr('복사')}</button><button className="primary" disabled={unavailable} onClick={()=>void output(false)}>{tr('TXT 저장')}</button></>}</div>
  <p className="activity-note">{!localJournal&&<>{tr('이 기기에서는 기존 완료 기록만 표시합니다.')} </>}{tr('저장된 변경·완료 시각 순서이며, 실제 작업 시간은 아닙니다.')}</p>
  {error?<p role="alert" className="inline-error">{error}</p>:!loading&&from&&to&&from>to?<p role="alert">{tr('종료일은 시작일 이후여야 합니다.')}</p>:!loading&&textOpen?<textarea className="activity-text" aria-label={tr('활동 기록 텍스트')} value={text} readOnly/>:<ol className="activity-list">{!loading&&filtered.slice(0,limit).map((event,index)=><li key={event.id} data-activity-id={event.id}><span>{index+1}</span><div><strong>{event.title}</strong><p>{event.actions.map(action=>tr(action)).join(' · ')}{event.kind!=='change'&&' · '+tr(event.kind==='undo'?'실행 취소':'재실행')}</p>{event.details.map((detail,i)=><small key={i}>{detail}</small>)}<small>{event.place} · {new Date(event.at).toLocaleString(localeTag(),{hour12:false})}{event.legacy?' · '+tr('기존 완료 기록'):''}</small></div></li>)}</ol>}
  {!loading&&!error&&!filtered.length&&<p>{tr('조건에 맞는 활동 기록이 없습니다.')}</p>}
  {!textOpen&&!loading&&!error&&filtered.length>limit&&<button className="secondary" onClick={()=>setLimit(n=>n+100)}>{tr('더 보기')}</button>}
  {message&&<p role="status" className="activity-message">{message}</p>}
 </V2Dialog>;
}
