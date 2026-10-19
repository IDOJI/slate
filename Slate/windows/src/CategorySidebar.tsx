import {useEffect,useRef,useState,type DragEvent,type KeyboardEvent,type PointerEvent as ReactPointerEvent} from 'react';
import {t as tr} from './i18n';
import {sidebarCategories,categoryDotIndex,hasManualCategoryOrder} from './categoryOrder';
import {reorderPosition,sidebarLists} from './organizationModel';
import type {Category,Section,View} from './types';
import './category-order.css';

type DropHandlers={onDragOver:(event:DragEvent<HTMLElement>)=>void;onDragLeave:(event:DragEvent<HTMLElement>)=>void;onDrop:(event:DragEvent<HTMLElement>)=>void};
type Item={kind:'area'|'list';id:string;parent:string};
type Placement={item:Item;edge:'before'|'after'};
type Props={categories:Category[];view:View;busy:boolean;count:(id:string)=>number;onNavigate:(id:string)=>void;onMenu:(id:string,x:number,y:number)=>void;onReorder:(id:string,targetId:string,edge:'before'|'after')=>Promise<void>;taskDropTarget:(id:string)=>DropHandlers;onCategoryDragStart:()=>void;onAdd:()=>void;sections?:Section[];selectedSection?:string|null;sectionCount?:(id:string)=>number;onSection?:(id:string)=>void;sectionDropTarget?:(categoryId:string,sectionId:string)=>DropHandlers;sectionDisabled?:boolean;onAddSection?:(categoryId:string)=>void;onSectionReorder?:(id:string,targetId:string,edge:'before'|'after')=>Promise<void>;onSectionMenu?:(id:string,x:number,y:number)=>void;filtering?:boolean;orderMode?:'name'|'manual'};
export function CategorySidebar({categories,view,busy,count,onNavigate,onMenu,onReorder,taskDropTarget,onCategoryDragStart,onAdd,sections=[],selectedSection=null,sectionCount=()=>0,onSection,sectionDropTarget,sectionDisabled=false,onAddSection,onSectionReorder,onSectionMenu,filtering=false,orderMode}:Props){
 const rows=sidebarCategories(categories,orderMode),nav=useRef<HTMLElement>(null),pending=useRef(false);
 const pointer=useRef<{item:Item;x:number;y:number;active:boolean;target:Placement|null}|null>(null);
 const [collapsed,setCollapsed]=useState<Set<string>>(()=>{try{return new Set(JSON.parse(localStorage.getItem('slate.collapsed-areas.v2')??'[]') as string[]);}catch{return new Set();}});
 const [dragged,setDragged]=useState<Item|null>(null),[target,setTarget]=useState<Placement|null>(null),[invalid,setInvalid]=useState(false),[saving,setSaving]=useState(false),[notice,setNotice]=useState('');
 const [keyboard,setKeyboard]=useState<{item:Item;index:number}|null>(null);
 const getRows=(item:Item)=>item.kind==='area'?rows:sidebarLists(sections,item.parent);
 const locked=busy||saving||filtering;
 const cancel=()=>{pointer.current=null;setDragged(null);setTarget(null);setInvalid(false);setKeyboard(null);};
 const submit=async(item:Item,placement:{targetId:string;edge:'before'|'after'}|null)=>{
  cancel();if(!placement||pending.current)return;
  pending.current=true;setSaving(true);setNotice(tr('순서를 저장하는 중…'));
  try{if(item.kind==='area')await onReorder(item.id,placement.targetId,placement.edge);else await onSectionReorder?.(item.id,placement.targetId,placement.edge);setNotice(tr('순서를 변경했습니다.'));}
  catch(error){setNotice(error instanceof Error?error.message:tr('순서를 저장하지 못했습니다. 다시 시도해 주세요.'));}
  finally{pending.current=false;setSaving(false);}
 };
 useEffect(()=>{
  const move=(event:PointerEvent)=>{
   const state=pointer.current;if(!state)return;
   if(!state.active){if(Math.hypot(event.clientX-state.x,event.clientY-state.y)<6)return;state.active=true;setDragged(state.item);onCategoryDragStart();setNotice(tr('같은 영역 안에서 순서를 변경합니다. Esc로 취소합니다.'));}
   event.preventDefault();
   const element=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>(state.item.kind==='area'?'[data-organization-kind=area]':'[data-organization-kind]');
   const item=element?{kind:element.dataset.organizationKind as Item['kind'],id:element.dataset.organizationId!,parent:element.dataset.organizationParent!}:null;
   const allowed=item?.kind===state.item.kind&&item.parent===state.item.parent;
   setInvalid(!!item&&!allowed);let placement:Placement|null=null;
   if(allowed&&item.id!==state.item.id){const box=element!.getBoundingClientRect();placement={item,edge:event.clientY<box.top+box.height/2?'before':'after'};}
   state.target=placement;setTarget(placement);
   const scroll=nav.current?.closest<HTMLElement>('.sidebar-scroll')??nav.current;
   if(scroll){const box=scroll.getBoundingClientRect();if(event.clientY<box.top+32)scroll.scrollTop-=12;else if(event.clientY>box.bottom-32)scroll.scrollTop+=12;}
  };
  const end=(event:PointerEvent)=>{const state=pointer.current;if(!state)return;const placement=state.active?state.target:null;const inside=nav.current?.contains(document.elementFromPoint(event.clientX,event.clientY));if(placement&&inside)void submit(state.item,{targetId:placement.item.id,edge:placement.edge});else cancel();};
  const escape=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape'&&pointer.current){event.preventDefault();event.stopPropagation();cancel();}};
  const stop=()=>cancel();window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',end);window.addEventListener('pointercancel',stop);window.addEventListener('blur',stop);window.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',stop);window.removeEventListener('blur',stop);window.removeEventListener('keydown',escape);};
 });
 const begin=(event:ReactPointerEvent<HTMLButtonElement>,item:Item)=>{if(locked||event.button!==0||item.kind==='list'&&!onSectionReorder)return;event.preventDefault();event.stopPropagation();event.currentTarget.focus();setKeyboard(null);pointer.current={item,x:event.clientX,y:event.clientY,active:false,target:null};};
 const handleKey=(event:KeyboardEvent<HTMLButtonElement>,item:Item)=>{
  if(event.nativeEvent.isComposing||event.repeat&&[' ','Enter'].includes(event.key))return;
  const ordered=getRows(item),index=ordered.findIndex(row=>row.id===item.id),lifted=keyboard?.item.id===item.id;
  if(event.key==='Tab'){if(lifted){cancel();setNotice(tr('정렬을 취소했습니다.'));}return;}
  if(locked)return;
  if(event.key==='Escape'&&lifted){event.preventDefault();event.stopPropagation();cancel();setNotice(tr('정렬을 취소했습니다.'));return;}
  if(event.altKey&&['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();event.stopPropagation();void submit(item,reorderPosition(ordered,item.id,index+(event.key==='ArrowUp'?-1:1)));return;}
  if(event.key===' '||event.key==='Enter'&&lifted){event.preventDefault();event.stopPropagation();if(lifted)void submit(item,reorderPosition(ordered,item.id,keyboard.index));else{setKeyboard({item,index});setNotice(tr('위아래 방향키로 순서를 바꾸고 Enter로 적용하세요.'));}return;}
  if(lifted&&['ArrowUp','ArrowDown','Home','End'].includes(event.key)){event.preventDefault();event.stopPropagation();const next=event.key==='Home'?0:event.key==='End'?ordered.length-1:Math.max(0,Math.min(ordered.length-1,keyboard.index+(event.key==='ArrowUp'?-1:1)));setKeyboard({item,index:next});setNotice(`${next+1} / ${ordered.length}`);}
 };
 const preview=<T extends {id:string}>(ordered:T[],kind:Item['kind'],parent:string):T[]=>{
  if(!keyboard||keyboard.item.kind!==kind||keyboard.item.parent!==parent)return ordered;
  const row=ordered.find(row=>row.id===keyboard.item.id);if(!row)return ordered;const next=ordered.filter(row=>row!==row);next.splice(keyboard.index,0,row);return next;
 };
 const rowClass=(item:Item)=>`${dragged?.id===item.id?' category-drag-source':''}${keyboard?.item.id===item.id?' organization-lifted':''}${target?.item.id===item.id?' category-drop-'+target.edge:''}`;
 const menuAt=(event:KeyboardEvent<HTMLElement>,id:string,open:(id:string,x:number,y:number)=>void)=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();event.stopPropagation();const box=event.currentTarget.getBoundingClientRect();open(id,box.right,box.top);}};
 const handle=(item:Item,name:string)=><button className="organization-handle" type="button" disabled={locked||item.kind==='list'&&!onSectionReorder} aria-label={tr('{0} 순서 변경',name)} aria-pressed={keyboard?.item.id===item.id} title={tr('드래그 또는 Space로 순서 변경')} onPointerDown={event=>begin(event,item)} onKeyDown={event=>handleKey(event,item)}><span aria-hidden="true">⠿</span></button>;
 return <nav ref={nav} className="categories organization-tree" aria-label={tr('내 영역')} data-category-order={orderMode??(hasManualCategoryOrder(categories)?'manual':'name')} data-reorder-invalid={invalid||undefined}>
  {preview(rows,'area','workspace').map(row=>{const item:Item={kind:'area',id:row.id,parent:'workspace'},expanded=!collapsed.has(row.id),lists=sidebarLists(sections,row.id);return <div className={'organization-area'+rowClass(item)} key={row.id} data-organization-kind="area" data-organization-id={row.id} data-organization-parent="workspace">
   <div className="organization-area-row">
    <button type="button" className="organization-disclosure" aria-label={tr('{0} 목록 {1}',row.name,expanded?tr('접기'):tr('펼치기'))} aria-expanded={expanded} aria-controls={`area-lists-${row.id}`} onClick={()=>setCollapsed(current=>{const next=new Set(current);if(next.has(row.id))next.delete(row.id);else next.add(row.id);try{localStorage.setItem('slate.collapsed-areas.v2',JSON.stringify([...next]));}catch{}return next;})}><span aria-hidden="true">{expanded?'⌄':'›'}</span></button>
    {handle(item,row.name)}
    <button type="button" data-category-id={row.id} className={`nav-item ${view===`category:${row.id}`&&!selectedSection?'active':''}`} aria-current={view===`category:${row.id}`&&!selectedSection?'page':undefined} onClick={()=>onNavigate(row.id)} onContextMenu={event=>{event.preventDefault();onMenu(row.id,event.clientX,event.clientY);}} onKeyDown={event=>menuAt(event,row.id,onMenu)} {...taskDropTarget(row.id)}><span className={`category-dot color-${categoryDotIndex(row.id)}`}/><span className="category-name">{row.name}</span><small>{count(row.id)||''}</small></button>
    {onAddSection&&<button type="button" className="organization-tool" aria-label={tr('{0}에 목록 추가',row.name)} disabled={busy} onClick={()=>onAddSection(row.id)}>＋</button>}
    <button type="button" className="organization-tool" aria-label={tr('{0} 영역 메뉴',row.name)} onClick={event=>{const box=event.currentTarget.getBoundingClientRect();onMenu(row.id,box.right,box.top);}}>···</button>
   </div>
   {expanded&&onSection&&<div className="category-section-tree" id={`area-lists-${row.id}`}>{preview(lists,'list',row.id).map(section=>{const item:Item={kind:'list',id:section.id,parent:row.id};return <div key={section.id} className={'organization-list-row'+rowClass(item)} data-organization-kind="list" data-organization-id={section.id} data-organization-parent={row.id}>
    {handle(item,section.name)}<button type="button" className="organization-list-name" data-sidebar-section-id={section.id} aria-current={view===`category:${row.id}`&&selectedSection===section.id?'page':undefined} disabled={sectionDisabled} {...sectionDropTarget?.(row.id,section.id)} onClick={()=>onSection(section.id)} onContextMenu={event=>{if(onSectionMenu){event.preventDefault();onSectionMenu(section.id,event.clientX,event.clientY);}}} onKeyDown={event=>{if(onSectionMenu)menuAt(event,section.id,onSectionMenu);}}><span>{section.name}</span><small>{sectionCount(section.id)||''}</small></button>
    {onSectionMenu&&<button type="button" className="organization-tool" aria-label={tr('{0} 목록 메뉴',section.name)} onClick={event=>{const box=event.currentTarget.getBoundingClientRect();onSectionMenu(section.id,box.right,box.top);}}>···</button>}
   </div>;})}{!lists.length&&onAddSection&&<button type="button" className="organization-empty-list" onClick={()=>onAddSection(row.id)}>{tr('목록 추가')}</button>}</div>}
  </div>;})}
  <button className="add-category" onClick={onAdd}><span aria-hidden="true">＋</span> {tr('영역 추가')}</button>
  {invalid&&dragged&&<p className="organization-reorder-help">{tr('다른 영역으로 이동하려면 메뉴를 사용하세요.')}</p>}
  <span className="organization-announcement" role="status" aria-live="polite">{invalid?tr('다른 영역으로는 드래그 정렬할 수 없습니다. 이동 메뉴를 사용해 주세요.'):notice}</span>
 </nav>;
}
