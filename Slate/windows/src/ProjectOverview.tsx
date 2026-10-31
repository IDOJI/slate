import {t as tr} from './i18n';
import {useState} from 'react';
import {projectOverviewStats} from './projectOverviewModel';
import type {Task,Section} from './types';
export function ProjectOverview({tasks,sections,today,selectedSection,disabled,editable,onJump,onAdd,onRename,onHistory,onActivity,onLegacy,onDelete}:{tasks:Task[];sections:Section[];today:string;selectedSection:string|null;disabled:boolean;editable:boolean;onJump:(id:string)=>void;onAdd:()=>void;onRename:()=>void;onHistory:()=>void;onActivity?:()=>void;onLegacy?:()=>void;onDelete:()=>void}){
 const stats=projectOverviewStats(tasks,today);
 const [moreOpen,setMoreOpen]=useState(false);
 return <section className="project-overview" aria-label={tr('카테고리 개요')}>
  <div className="project-overview-top"><div className="project-stats"><span><b>{stats.remaining}</b>{tr('미완료')}</span>{stats.overdue>0&&<span className="project-overdue"><b>{stats.overdue}</b>{tr('기한 지남')}</span>}{stats.total>0&&<span className="project-completion"><progress aria-label={tr('카테고리 완료율')} value={stats.completed} max={stats.total}/>{stats.completed}/{stats.total}</span>}</div>
   <div className="project-actions"><button type="button" className="project-add-section" disabled={disabled} onClick={onAdd}><span aria-hidden="true">＋</span>{tr('섹션 추가')}</button>{editable&&<details className="project-more" onToggle={e=>setMoreOpen(e.currentTarget.open)} onClick={e=>{if((e.target as HTMLElement).closest('button'))e.currentTarget.open=false;}} onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}
    if(['Enter',' '].includes(e.key)&&e.target===e.currentTarget.querySelector('summary'))e.stopPropagation();
    if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();e.stopPropagation();e.currentTarget.open=true;const buttons=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')],index=buttons.indexOf(document.activeElement as HTMLButtonElement),next=index<0?(e.key==='ArrowDown'?0:buttons.length-1):(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus();}
   }}><summary role="button" aria-expanded={moreOpen} aria-label={tr('카테고리 메뉴')} title={tr('카테고리 메뉴')}>⋯</summary><div className="project-more-options"><button type="button" onClick={onRename}>{tr('이름 변경')}</button><button type="button" onClick={onHistory}>{tr('프로젝트 기록')}</button><button type="button" onClick={onActivity??onHistory}>{tr('활동 기록')}</button>{onLegacy&&<button type="button" disabled={disabled} onClick={onLegacy}>{tr('레거시로 보관')}</button>}<button type="button" className="subtle-danger" onClick={onDelete}>{tr('카테고리 삭제')}</button></div></details>}</div>
  </div>
  {sections.length>0&&<nav className="project-section-nav" aria-label={tr('섹션 이동')}>{sections.map(section=>{const count=tasks.filter(task=>task.sectionId===section.id&&!task.deletedAt&&!task.completedAt).length;return <button key={section.id} type="button" data-section-jump-id={section.id} aria-pressed={selectedSection===section.id} disabled={disabled} onClick={()=>onJump(section.id)}><span>{section.name}</span><small>{count}</small></button>;})}</nav>}
 </section>;
}
