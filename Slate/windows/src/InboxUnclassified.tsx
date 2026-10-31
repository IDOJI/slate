import type {HTMLAttributes,ReactNode} from 'react';
import {t as tr} from './i18n';
import {sidebarCategories,categoryDotIndex} from './categoryOrder';
import type {Category} from './types';
import './inbox-unclassified.css';

export type InboxTab='list'|'unclassified';
export function InboxTabs({tab,count,disabled,onChange}:{tab:InboxTab;count:number;disabled:boolean;onChange:(tab:InboxTab)=>void}){
 const options=[{id:'list' as const,label:tr('목록')},{id:'unclassified' as const,label:tr('미분류')}];
 return <div className="inbox-tabs" role="tablist" aria-label={tr('수집함 보기')} onKeyDown={event=>{
  if(disabled||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  const next=event.key==='Home'?'list':event.key==='End'?'unclassified':tab==='list'?'unclassified':'list';
  document.getElementById(`inbox-${next}-tab`)?.focus();onChange(next);
 }}>{options.map(option=><button type="button" role="tab" key={option.id} id={`inbox-${option.id}-tab`} aria-selected={tab===option.id} aria-controls={`inbox-${option.id}-panel`} tabIndex={tab===option.id?0:-1} disabled={disabled} onClick={()=>onChange(option.id)}>{option.label}{option.id==='unclassified'&&<small>{count}</small>}</button>)}</div>;
}

type DropHandlers=Pick<HTMLAttributes<HTMLElement>,'onDragOver'|'onDragLeave'|'onDrop'>;
export function InboxUnclassified({categories,children,count,selectedCount,busy,dropTarget,onAssign,onAdd}:{categories:Category[];children:ReactNode;count:number;selectedCount:number;busy:boolean;dropTarget:(id:string)=>DropHandlers;onAssign:(id:string)=>void;onAdd:()=>void}){
 const rows=sidebarCategories(categories);
 return <div className="inbox-unclassified-workspace" id="inbox-unclassified-panel" role="tabpanel" aria-labelledby="inbox-unclassified-tab">
  <div className="inbox-unclassified-list">{children}{!count&&<p className="inbox-unclassified-empty">{tr('미분류 할 일이 없습니다.')}</p>}</div>
  <aside className="inbox-category-targets" aria-label={tr('카테고리 배정')}>
   <h2>{tr('카테고리')}</h2>
   <div className="inbox-category-target-list">{rows.map(category=><div key={category.id} className="inbox-category-target" data-inbox-category-id={category.id} {...dropTarget(category.id)}><button type="button" disabled={busy||!selectedCount} aria-label={tr('선택한 할 일을 {0}에 분류',category.name)} onClick={()=>onAssign(category.id)}><span className={`category-dot color-${categoryDotIndex(category.id)}`} aria-hidden="true"/><span>{category.name}</span></button></div>)}</div>
   <button type="button" className="inbox-category-add" disabled={busy} onClick={onAdd}>＋ {tr('카테고리 추가')}</button>
  </aside>
 </div>;
}
