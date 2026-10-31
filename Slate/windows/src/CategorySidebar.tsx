import {useEffect,useRef,useState,type DragEvent,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {t as tr} from './i18n';
import {sidebarCategories,hasManualCategoryOrder} from './categoryOrder';
import {resolvedProjectColor} from './projectLifecycle';
import type {Category,View} from './types';
import './category-order.css';

type DropHandlers={onDragOver:(event:DragEvent<HTMLElement>)=>void;onDragLeave:(event:DragEvent<HTMLElement>)=>void;onDrop:(event:DragEvent<HTMLElement>)=>void};
type Props={categories:Category[];view:View;busy:boolean;count:(id:string)=>number;onNavigate:(id:string)=>void;onMenu:(id:string,x:number,y:number)=>void;onReorder:(id:string,targetId:string,edge:'before'|'after')=>Promise<void>;taskDropTarget:(id:string)=>DropHandlers;onCategoryDragStart:()=>void;onAdd:()=>void;filtering?:boolean;orderMode?:'name'|'manual';collapsed?:boolean};
export function CategorySidebar({categories,view,busy,count,onNavigate,onMenu,onReorder,taskDropTarget,onCategoryDragStart,onAdd,filtering=false,orderMode,collapsed=false}:Props){
 const rows=sidebarCategories(categories,orderMode),nav=useRef<HTMLElement>(null),pending=useRef(false),suppress=useRef(false),pointer=useRef<{id:string;x:number;y:number;active:boolean;target:{id:string;edge:'before'|'after'}|null}|null>(null);
 const [dragged,setDragged]=useState<string|null>(null),[target,setTarget]=useState<{id:string;edge:'before'|'after'}|null>(null),[notice,setNotice]=useState(''),[tooltip,setTooltip]=useState<{id:string;name:string;left:number;top:number}|null>(null);
 const locked=busy||pending.current||filtering;
 useEffect(()=>{nav.current?.querySelector<HTMLElement>('[aria-current=page]')?.scrollIntoView({block:'nearest'});setTooltip(null);},[view,collapsed]);
 function cancel(){pointer.current=null;setDragged(null);setTarget(null);}
 async function submit(id:string,destination:{id:string;edge:'before'|'after'}|null){cancel();if(!destination||destination.id===id||pending.current)return;pending.current=true;setNotice(tr('순서를 저장하는 중…'));try{await onReorder(id,destination.id,destination.edge);setNotice(tr('순서를 변경했습니다.'));}catch(error){setNotice((error as Error).message);}finally{pending.current=false;}}
 useEffect(()=>{
  const move=(event:PointerEvent)=>{const state=pointer.current;if(!state)return;if(!state.active){if(Math.hypot(event.clientX-state.x,event.clientY-state.y)<6)return;state.active=true;suppress.current=true;setDragged(state.id);setTooltip(null);onCategoryDragStart();}event.preventDefault();
   const element=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-category-id]'),id=element?.dataset.categoryId;
   const destination=id&&id!==state.id&&rows.some(row=>row.id===id)?{id,edge:event.clientY<element!.getBoundingClientRect().top+element!.getBoundingClientRect().height/2?'before' as const:'after' as const}:null;state.target=destination;setTarget(destination);
   const scroll=nav.current;if(scroll){const box=scroll.getBoundingClientRect();if(event.clientY<box.top+28)scroll.scrollTop-=12;else if(event.clientY>box.bottom-28)scroll.scrollTop+=12;}
  };
  const end=(event:PointerEvent)=>{const state=pointer.current;if(!state)return;const destination=state.active&&nav.current?.contains(document.elementFromPoint(event.clientX,event.clientY))?state.target:null;if(destination)void submit(state.id,destination);else cancel();};
  const stop=()=>cancel(),escape=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape'&&pointer.current){event.preventDefault();event.stopPropagation();cancel();}};
  window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',end);window.addEventListener('pointercancel',stop);window.addEventListener('blur',stop);window.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',stop);window.removeEventListener('blur',stop);window.removeEventListener('keydown',escape);};
 });
 function key(event:KeyboardEvent<HTMLElement>,id:string){if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();event.stopPropagation();const box=event.currentTarget.getBoundingClientRect();onMenu(id,box.right,box.top);}if(!locked&&event.altKey&&['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();event.stopPropagation();const index=rows.findIndex(row=>row.id===id),next=rows[index+(event.key==='ArrowUp'?-1:1)];if(next)void submit(id,{id:next.id,edge:event.key==='ArrowUp'?'before':'after'});}}
 function showName(element:HTMLElement,row:Category){const name=element.querySelector<HTMLElement>('.category-name');if(!collapsed&&(!name||name.scrollWidth<=name.clientWidth))return;const box=element.getBoundingClientRect();setTooltip({id:row.id,name:row.name,left:Math.max(8,Math.min(innerWidth-320,box.right+8)),top:Math.min(innerHeight-70,Math.max(8,box.top))});}
 const abbreviation=(name:string)=>Array.from(name.split('_').map(part=>part.trim()).filter(Boolean).at(-1)??name).slice(0,2).join('');
 return <nav id="project-navigation" ref={nav} className="categories sidebar-scroll project-list" aria-label={tr('프로젝트')} data-category-order={orderMode??(hasManualCategoryOrder(categories)?'manual':'name')}>
  {rows.map(row=><div key={row.id} className={`project-sidebar-row ${dragged===row.id?'category-drag-source':''} ${target?.id===row.id?'category-drop-'+target.edge:''}`}>
   <button type="button" data-category-id={row.id} className={`nav-item project-row ${view===`category:${row.id}`?'active':''}`} aria-current={view===`category:${row.id}`?'page':undefined} aria-label={tr('{0} · 할 일 {1}개',row.name,count(row.id))} aria-describedby={tooltip?.id===row.id?'project-name-tooltip':undefined} title={row.name} onPointerDown={event=>{if(!locked&&event.button===0){suppress.current=false;pointer.current={id:row.id,x:event.clientX,y:event.clientY,active:false,target:null};}}} onClick={event=>{if(suppress.current&&event.detail!==0){suppress.current=false;event.preventDefault();return;}suppress.current=false;onNavigate(row.id);}} onContextMenu={event=>{event.preventDefault();cancel();onMenu(row.id,event.clientX,event.clientY);}} onKeyDown={event=>key(event,row.id)} onMouseEnter={event=>showName(event.currentTarget,row)} onMouseLeave={()=>setTooltip(null)} onFocus={event=>showName(event.currentTarget,row)} onBlur={()=>setTooltip(null)} {...taskDropTarget(row.id)}><span className="category-dot" style={{backgroundColor:resolvedProjectColor(row).hex}} aria-hidden="true"/><span className="category-name">{row.name}</span>{collapsed&&<span className="project-abbreviation" aria-hidden="true">{abbreviation(row.name)}</span>}<small aria-hidden="true">{count(row.id)||''}</small></button>
   {!collapsed&&<button className="project-row-menu" type="button" aria-label={tr('{0} 프로젝트 메뉴',row.name)} title={tr('프로젝트 메뉴')} disabled={busy} onClick={event=>{const box=event.currentTarget.getBoundingClientRect();onMenu(row.id,box.right,box.top);}}>···</button>}
  </div>)}
  {!rows.length&&<div className="project-list-empty"><p>{tr('프로젝트가 없습니다.')}</p><button className="text-button" aria-label={tr('프로젝트 추가')} onClick={onAdd}>{collapsed?<span aria-hidden="true">+</span>:tr('프로젝트 추가')}</button></div>}
  <span className="organization-announcement" role="status" aria-live="polite">{notice}</span>
  {tooltip&&createPortal(<div id="project-name-tooltip" role="tooltip" className="project-name-tooltip" style={{left:tooltip.left,top:tooltip.top}}>{tooltip.name}</div>,document.body)}
 </nav>;
}
