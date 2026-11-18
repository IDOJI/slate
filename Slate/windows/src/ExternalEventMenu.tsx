import {useEffect,useLayoutEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {t as tr} from './i18n';
import type {TimeTableExternalEvent} from './TimeTable.tsx';
import {googleHex} from './googleColors';

export function ExternalEventMenu({event,x,y,anchor,busy,onOpen,onClose}:{event:TimeTableExternalEvent;x:number;y:number;anchor:HTMLElement;busy:boolean;onOpen?:()=>void;onClose:()=>void}) {
 const menu=useRef<HTMLDivElement>(null);
 const close=(restore=false)=>{onClose();if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});};
 useLayoutEffect(()=>{const element=menu.current!;const box=element.getBoundingClientRect();element.style.left=`${Math.max(8,Math.min(x,innerWidth-box.width-8))}px`;element.style.top=`${Math.max(8,Math.min(y,innerHeight-box.height-8))}px`;element.focus({preventScroll:true});element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true});},[x,y]);
 useEffect(()=>{const outside=(e:PointerEvent)=>{if(!menu.current?.contains(e.target as Node))onClose();};const scroll=(e:Event)=>{if(!menu.current?.contains(e.target as Node))onClose();};window.addEventListener('pointerdown',outside);window.addEventListener('resize',onClose);window.addEventListener('scroll',scroll,true);return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('resize',onClose);window.removeEventListener('scroll',scroll,true);};},[onClose]);
 return createPortal(<div ref={menu} className="category-context-menu google-event-menu" role="menu" aria-label={tr('일정 메뉴')} tabIndex={-1} style={{left:x,top:y}} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close(true);}else if(e.key==='Tab')close();else if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();}}}>
  <div className="context-category-name"><span className="google-event-color-dot" style={{background:googleHex(event.color)}} aria-hidden="true"/>{event.calendarName||tr('캘린더')}</div>
  <button type="button" role="menuitem" disabled={busy||!onOpen} onClick={()=>{close(true);onOpen?.();}}>{tr('구글 캘린더에서 열기')}<span aria-hidden="true">↗</span></button>
 </div>,document.body);
}
