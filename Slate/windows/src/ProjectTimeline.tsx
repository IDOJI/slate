import React,{useEffect,useRef} from 'react';
import {projectEvents} from './projectHistory';
import {compare} from './domain';
import type {Snapshot} from './types';
export function ProjectHistory({data,projectId,onClose}:{data:Snapshot;projectId:string;onClose:()=>void}){
 const dialog=useRef<HTMLDivElement>(null);
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();return()=>{if(previous?.isConnected)previous.focus();};},[]);
 const events=projectEvents(data,projectId),project=data.categories.find(c=>c.id===projectId);
 const remaining=data.tasks.filter(t=>t.categoryId===projectId&&!t.deletedAt&&!t.completedAt&&(!t.sectionId||data.sections.some(s=>s.id===t.sectionId&&!s.deletedAt))).sort(compare);
 return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div ref={dialog} className="project-history-dialog" role="dialog" aria-modal="true" aria-labelledby="project-history-title" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onClose();}if(e.key==='Tab'){e.preventDefault();dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();}}}>
  <header><div><small>프로젝트 나침반</small><h2 id="project-history-title">{project?.name??'프로젝트'} · 진행 기록</h2></div><button className="text-button" onClick={onClose} aria-label="프로젝트 기록 닫기">닫기</button></header>
  <p className="project-history-summary">완료 기록 {events.filter(x=>x.event.action==='completed').length}회 · 현재 남은 일 {remaining.length}개</p>
  <div className="project-history-scroll"><h3>걸어온 길</h3><p className="project-history-help">먼저 완료한 일부터 표시합니다. 이름 변경·완료 취소·삭제 후에도 새 기록은 보존됩니다.</p>
  {events.length?<ol className="project-history-events">{events.map(({id,event,legacy},index)=><li key={id}><span className="project-history-number">{index+1}</span><div><strong>{event.title}</strong><div className="project-history-meta"><span>{event.action==='completed'?'완료':'완료 취소'}</span>{event.sectionName&&<span>{event.sectionName}</span>}<time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleString('ko-KR',{hour12:false})}</time>{legacy&&<span>기존 완료 항목</span>}</div></div></li>)}</ol>:<p>아직 완료 기록이 없습니다.</p>}
  <h3>앞으로 할 일</h3><p className="project-history-help">현재 프로젝트의 목록 순서입니다. 자동으로 우선순위를 정하지 않습니다.</p>{remaining.length?<ul className="project-history-next">{remaining.map(t=><li key={t.id}>{t.title}</li>)}</ul>:<p>남은 할일이 없습니다.</p>}
  <p className="project-history-help">기존 항목은 현재 저장된 완료 시각만 표시됩니다. 기기 간 순서는 각 기기의 기록 시각을 기준으로 합니다.</p></div>
 </div></div>;
}
