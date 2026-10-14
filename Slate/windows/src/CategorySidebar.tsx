import {Fragment,useEffect,useRef,useState,type DragEvent} from 'react';
import {t as tr} from './i18n';
import {sidebarCategories,categoryDotIndex,hasManualCategoryOrder} from './categoryOrder';
import type {Category,Section,View} from './types';
import './category-order.css';

type DropHandlers={onDragOver:(event:DragEvent<HTMLElement>)=>void;onDragLeave:(event:DragEvent<HTMLElement>)=>void;onDrop:(event:DragEvent<HTMLElement>)=>void};
export function CategorySidebar({categories,view,busy,count,onNavigate,onMenu,onReorder,taskDropTarget,onCategoryDragStart,onAdd,sections=[],selectedSection=null,sectionCount=()=>0,onSection,sectionDropTarget,sectionDisabled=false}:{categories:Category[];view:View;busy:boolean;count:(id:string)=>number;onNavigate:(id:string)=>void;onMenu:(id:string,x:number,y:number)=>void;onReorder:(id:string,targetId:string,edge:'before'|'after')=>Promise<void>;taskDropTarget:(id:string)=>DropHandlers;onCategoryDragStart:()=>void;onAdd:()=>void;sections?:Section[];selectedSection?:string|null;sectionCount?:(id:string)=>number;onSection?:(id:string)=>void;sectionDropTarget?:(categoryId:string,sectionId:string)=>DropHandlers;sectionDisabled?:boolean}){
 const rows=sidebarCategories(categories),source=useRef<string|null>(null),pending=useRef(false),suppressClick=useRef(false);
 const [dragged,setDragged]=useState<string|null>(null),[target,setTarget]=useState<{id:string;edge:'before'|'after'}|null>(null);
 const end=()=>{source.current=null;setDragged(null);setTarget(null);};
 useEffect(()=>{const cancel=()=>end();window.addEventListener('blur',cancel);return()=>window.removeEventListener('blur',cancel);},[]);
 const edge=(event:DragEvent<HTMLElement>)=>event.clientY<event.currentTarget.getBoundingClientRect().top+event.currentTarget.getBoundingClientRect().height/2?'before' as const:'after' as const;
 return <nav className="categories" aria-label={tr('카테고리')} data-category-order={hasManualCategoryOrder(categories)?'manual':'name'} title={tr('기본 이름순 · 드래그하여 순서 변경')}>
  {rows.map(row=>{const taskDrop=taskDropTarget(row.id),position=target?.id===row.id?target.edge:'';return <Fragment key={row.id}><button data-category-id={row.id} draggable={!busy} className={`nav-item ${view===`category:${row.id}`?'active':''} ${dragged===row.id?'category-drag-source':''} ${position?'category-drop-'+position:''}`} onClick={()=>{if(suppressClick.current){suppressClick.current=false;return;}onNavigate(row.id);}} onContextMenu={event=>{event.preventDefault();onMenu(row.id,event.clientX,event.clientY);}} onKeyDown={event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();event.stopPropagation();const box=event.currentTarget.getBoundingClientRect();onMenu(row.id,box.right,box.top);}}}
   onPointerDown={()=>{suppressClick.current=false;}} onDragStart={event=>{if(busy||pending.current){event.preventDefault();return;}onCategoryDragStart();source.current=row.id;setDragged(row.id);suppressClick.current=true;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-slate-category',row.id);}}
   onDragEnd={end} onDragOver={event=>{if(!source.current){taskDrop.onDragOver(event);return;}event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';if(source.current!==row.id)setTarget({id:row.id,edge:edge(event)});else setTarget(null);}}
   onDragLeave={event=>{if(!source.current){taskDrop.onDragLeave(event);return;}if(!event.currentTarget.contains(event.relatedTarget as Node|null))setTarget(current=>current?.id===row.id?null:current);}}
   onDrop={event=>{const id=source.current;if(!id){taskDrop.onDrop(event);return;}event.preventDefault();event.stopPropagation();const placement=edge(event);end();if(id===row.id||pending.current)return;pending.current=true;void onReorder(id,row.id,placement).catch(()=>{}).finally(()=>{pending.current=false;});}}>
   <span className={`category-dot color-${categoryDotIndex(row.id)}`}/><span className="category-name">{row.name}</span><small>{count(row.id)||''}</small>
  </button>{view===`category:${row.id}`&&onSection&&<div className="category-section-tree">{sections.filter(section=>section.categoryId===row.id&&!section.deletedAt).map(section=><button key={section.id} type="button" data-sidebar-section-id={section.id} aria-current={selectedSection===section.id?'location':undefined} disabled={sectionDisabled} {...sectionDropTarget?.(row.id,section.id)} onClick={()=>onSection(section.id)}><span>{section.name}</span><small>{sectionCount(section.id)||'–'}</small></button>)}</div>}</Fragment>;})}
  <button className="add-category" onClick={onAdd}><span aria-hidden="true">＋</span> {tr(' 카테고리 추가')}</button>
 </nav>;
}
