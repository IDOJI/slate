import {useMemo,useState} from 'react';
import type {Change,Snapshot} from './types';
import {moveSectionToCategory} from './domain';
import {validateOrganizationName} from './organizationModel';
import {t as tr} from './i18n';
import {V2Dialog} from './V2Dialog';
export function listMoveFingerprint(data:Snapshot,id:string){return JSON.stringify([data.sections.find(s=>s.id===id),data.tasks.filter(t=>t.sectionId===id).sort((a,b)=>a.id.localeCompare(b.id))]);}
export function planListMove(data:Snapshot,id:string,destination:string,name:string,expected:string):Change[]{
 if(listMoveFingerprint(data,id)!==expected)throw Error('목록이 변경되었습니다. 창을 닫고 최신 내용을 확인한 뒤 다시 이동하세요.');
 const section=data.sections.find(s=>s.id===id&&!s.deletedAt);if(!section)throw Error('이동할 목록이 없습니다.');
 const valid=validateOrganizationName(name,data.sections.filter(s=>s.categoryId===destination),id);
 return moveSectionToCategory(data,id,destination).map(c=>c.entity==='sections'&&c.value.id===id?{...c,value:{...c.value,name:valid}}:c);
}
export function ListMoveDialog({data,id,onClose,onMove,blockedReason}:{data:Snapshot;id:string;onClose:()=>void;onMove:(destination:string,name:string,fingerprint:string)=>Promise<void>;blockedReason?:string}){
 const section=data.sections.find(s=>s.id===id)!;
 const [destination,setDestination]=useState(''),[name,setName]=useState(section.name),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const frozen=useMemo(()=>({fingerprint:listMoveFingerprint(data,id),tasks:data.tasks.filter(t=>t.sectionId===id),source:data.categories.find(c=>c.id===section.categoryId)?.name}),[id]);
 const target=data.categories.find(c=>c.id===destination);
 let invalid='';try{if(destination)validateOrganizationName(name,data.sections.filter(s=>s.categoryId===destination),id);}catch(e){invalid=(e as Error).message;}
 async function move(){if(!destination||invalid||busy||blockedReason)return;setBusy(true);setError('');try{await onMove(destination,name,frozen.fingerprint);onClose();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <V2Dialog title={tr('목록 이동')} onClose={onClose} busy={busy}><dl className="list-move-summary"><dt>{tr('현재 위치')}</dt><dd>{frozen.source} › {section.name}</dd></dl><label>{tr('이동할 영역')}<select aria-label={tr('이동할 영역')} value={destination} disabled={busy} onChange={e=>{setDestination(e.target.value);setError('');}}><option value="">{tr('영역 선택')}</option>{data.categories.filter(c=>!c.deletedAt&&c.id!==section.categoryId).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>{tr('이동 후 목록 이름')}<input aria-label={tr('이동 후 목록 이름')} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label>{target&&<p className="move-destination">{tr('이동 후')} · {target.name} › {name.trim()}</p>}<p>{tr('미완료 {0}개 · 완료 {1}개 · 휴지통 {2}개',frozen.tasks.filter(t=>!t.completedAt&&!t.deletedAt).length,frozen.tasks.filter(t=>!!t.completedAt&&!t.deletedAt).length,frozen.tasks.filter(t=>!!t.deletedAt).length)}</p><p className="hint">{tr('할 일과 첨부파일을 유지하고 대상 영역의 마지막에 배치합니다.')}</p>{blockedReason&&<p role="status" className="inline-error">{blockedReason}</p>}{(invalid||error)&&<p role="alert" className="inline-error">{tr(invalid||error)}</p>}<div className="button-row"><button className="secondary" disabled={busy} onClick={onClose}>{tr('취소')}</button><button className="primary" disabled={!destination||!!invalid||busy||!!blockedReason} onClick={()=>void move()}>{tr('이동')}</button></div></V2Dialog>;
}
