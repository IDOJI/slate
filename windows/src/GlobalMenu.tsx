import {useEffect,useRef,type ReactNode} from 'react';
import {t as tr} from './i18n';
export type GlobalMenuItem={id:string;label:string;icon:ReactNode;action:()=>void;count?:number;selected?:boolean;disabled?:boolean};
export function GlobalMenu({items,onClose}:{items:GlobalMenuItem[][];onClose:()=>void}){
 const menu=useRef<HTMLDivElement>(null);
 useEffect(()=>{menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node)&&!(event.target as HTMLElement).closest('.global-menu-toggle'))onClose();};window.addEventListener('pointerdown',outside);return()=>window.removeEventListener('pointerdown',outside);},[]);
 return <div ref={menu} className="global-menu" role="menu" aria-label={tr('전역 메뉴')} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();onClose();document.querySelector<HTMLButtonElement>('.global-menu-toggle')?.focus();}if(['ArrowUp','ArrowDown','Home','End'].includes(event.key)){event.preventDefault();const buttons=[...menu.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')],index=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length]?.focus();}}}>
  {items.map((group,index)=><div key={index} role="group">{group.map(item=><button key={item.id} type="button" role="menuitem" data-global-action={item.id} aria-current={item.selected?'page':undefined} disabled={item.disabled} onClick={()=>{onClose();item.action();}}><span className={`global-menu-icon nav-icon icon-${item.id}`} aria-hidden="true">{item.icon}</span><span>{item.label}</span>{!!item.count&&<small>{item.count}</small>}</button>)}</div>)}
 </div>;
}
