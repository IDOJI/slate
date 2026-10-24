import {useEffect,useId,useMemo,useRef,useState,type ReactNode,type PointerEvent as ReactPointerEvent} from 'react';
import {t as tr} from './i18n';
import {NAVIGATION_ORDER_KEY,loadNavigationOrder,normalizeNavigationOrder,moveNavigationItem,navigationShortcutIndex,navigationShortcutLabel} from './navigationOrder';

type NavigationItem={id:string;label:string;icon:ReactNode;action:()=>void;selected?:boolean};
type DropTarget={id:string;edge:'before'|'after'};
type Drag={id:string;x:number;y:number;pointerId:number;active:boolean;target:DropTarget|null};
export function GlobalNavigation({items,blocked=false,onError}:{items:NavigationItem[][];blocked?:boolean;onError?:(message:string)=>void}){
 const bar=useRef<HTMLElement>(null),tooltipId=useId();
 const flat=useMemo(()=>items.flat(),[items]),ids=useMemo(()=>flat.map(item=>item.id),[flat]);
 const [order,setOrder]=useState(()=>loadNavigationOrder(ids)),[dragging,setDragging]=useState<string|null>(null),[target,setTarget]=useState<DropTarget|null>(null);
 const ordered=normalizeNavigationOrder(order,ids).map(id=>flat.find(item=>item.id===id)!);
 const latest=useRef({ordered,blocked});latest.current={ordered,blocked};
 const drag=useRef<Drag|null>(null),suppressClickUntil=useRef(0);
 const [hint,setHint]=useState<{id:string;label:string;shortcut:string;x:number;y:number}|null>(null);
 const modifier=window.webkit?.messageHandlers?.slate?'⌘':'Ctrl';
 function cancel(){const current=drag.current;drag.current=null;setDragging(null);setTarget(null);if(current?.active)suppressClickUntil.current=Date.now()+350;if(current&&bar.current?.hasPointerCapture(current.pointerId))bar.current.releasePointerCapture(current.pointerId);}
 useEffect(()=>{const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&drag.current){event.preventDefault();event.stopPropagation();cancel();return;}const index=navigationShortcutIndex(event),state=latest.current;if(index===null||event.defaultPrevented||event.keyCode===229||state.blocked||drag.current||document.querySelector('[role="dialog"],.overlay')||(event.target instanceof HTMLElement&&event.target.closest('input,textarea,select,[contenteditable="true"]')))return;const item=state.ordered[index];if(!item)return;event.preventDefault();event.stopPropagation();if(!event.repeat){setHint(null);item.action();}};
  const release=(event:KeyboardEvent)=>{if(event.key==='Control'||event.key==='Meta')cancel();},blur=()=>{cancel();setHint(null);};
  window.addEventListener('keydown',key,true);window.addEventListener('keyup',release);window.addEventListener('blur',blur);
  return()=>{window.removeEventListener('keydown',key,true);window.removeEventListener('keyup',release);window.removeEventListener('blur',blur);};
 },[]);
 function show(button:HTMLButtonElement,item:NavigationItem,index:number){if(drag.current?.active)return;const rect=button.getBoundingClientRect();setHint({id:item.id,label:item.label,shortcut:navigationShortcutLabel(index,modifier),x:Math.max(90,Math.min(window.innerWidth-90,rect.left+rect.width/2)),y:rect.bottom+7});}
 function startDrag(event:ReactPointerEvent<HTMLButtonElement>,id:string){if(blocked||event.button!==0||!(event.ctrlKey||event.metaKey)||event.altKey||event.shiftKey)return;drag.current={id,x:event.clientX,y:event.clientY,pointerId:event.pointerId,active:false,target:null};bar.current?.setPointerCapture(event.pointerId);setHint(null);}
 function move(event:ReactPointerEvent<HTMLElement>){const current=drag.current;if(!current||current.pointerId!==event.pointerId)return;if(!(event.ctrlKey||event.metaKey)){cancel();return;}if(!current.active){if(Math.hypot(event.clientX-current.x,event.clientY-current.y)<5)return;current.active=true;setDragging(current.id);}event.preventDefault();
  const button=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLButtonElement>('[data-global-action]');let next:DropTarget|null=null;if(button&&bar.current?.contains(button)&&button.dataset.globalAction!==current.id){const rect=button.getBoundingClientRect();next={id:button.dataset.globalAction!,edge:event.clientX<rect.left+rect.width/2?'before':'after'};}current.target=next;setTarget(next);
  const rect=bar.current!.getBoundingClientRect();if(event.clientX<rect.left+30)bar.current!.scrollLeft-=16;else if(event.clientX>rect.right-30)bar.current!.scrollLeft+=16;
 }
 function finish(event:ReactPointerEvent<HTMLElement>){const current=drag.current;if(!current||current.pointerId!==event.pointerId)return;const next=current.active&&(event.ctrlKey||event.metaKey)&&current.target&&bar.current?.contains(document.elementFromPoint(event.clientX,event.clientY));cancel();if(!next||!current.target)return;
  const updated=moveNavigationItem(latest.current.ordered.map(item=>item.id),current.id,current.target.id,current.target.edge);setOrder(updated);try{localStorage.setItem(NAVIGATION_ORDER_KEY,JSON.stringify(updated));}catch{onError?.(tr('상단 탭 순서를 저장하지 못했습니다. 이번 실행에서만 유지됩니다.'));}
  requestAnimationFrame(()=>bar.current?.querySelector<HTMLButtonElement>(`[data-global-action="${current.id}"]`)?.focus({preventScroll:true}));
 }
 let offset=0;
 return <><nav ref={bar} className="global-toolbar" data-reordering={dragging?true:undefined} aria-label={tr('전역 메뉴')} onScroll={()=>setHint(null)} onPointerMove={move} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={()=>{if(drag.current)cancel();}} onKeyDown={event=>{
  if(event.key==='Escape'&&drag.current){event.preventDefault();event.stopPropagation();cancel();return;}
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();if(event.key==='Escape'){setHint(null);return;}
  const buttons=[...bar.current!.querySelectorAll<HTMLButtonElement>('button')],index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length]?.focus();
 }}><div className="global-navigation">
  {items.map((group,groupIndex)=>{const start=offset;offset+=group.length;return <div key={groupIndex} className="global-navigation-group" role="group">{ordered.slice(start,offset).map((item,index)=><button key={item.id} type="button" className="global-navigation-button" data-global-action={item.id} data-dragging={dragging===item.id?true:undefined} data-drop-edge={target?.id===item.id?target.edge:undefined} aria-label={item.label} aria-keyshortcuts={navigationShortcutLabel(start+index,modifier==='⌘'?'Meta':'Control')} aria-current={item.selected?'page':undefined} aria-describedby={hint?.id===item.id?tooltipId:undefined} onPointerDown={event=>startDrag(event,item.id)} onDragStart={event=>event.preventDefault()} onFocus={event=>show(event.currentTarget,item,start+index)} onBlur={()=>setHint(null)} onPointerEnter={event=>show(event.currentTarget,item,start+index)} onPointerLeave={()=>setHint(null)} onClick={event=>{if(Date.now()<suppressClickUntil.current){event.preventDefault();event.stopPropagation();return;}setHint(null);item.action();}}><span aria-hidden="true">{item.icon}</span></button>)}</div>;})}
 </div></nav>{hint&&<div id={tooltipId} className="navigation-tooltip" role="tooltip" style={{left:hint.x,top:hint.y}}>{hint.label}<kbd>{hint.shortcut}</kbd></div>}</>;
}
