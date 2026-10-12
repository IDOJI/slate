import {useEffect,useLayoutEffect,useRef} from 'react';
import {t as tr} from './i18n';
import type {Task} from './types';

export function DdayContextMenu({task,x,y,onEdit,onRemove,onClose}:{task:Task;x:number;y:number;onEdit:()=>void;onRemove:()=>void;onClose:()=>void}){
  const menu=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{const element=menu.current!,box=element.getBoundingClientRect();element.style.left=`${Math.max(8,Math.min(x,innerWidth-box.width-8))}px`;element.style.top=`${Math.max(8,Math.min(y,innerHeight-box.height-8))}px`;element.querySelector<HTMLButtonElement>('button')?.focus();},[x,y]);
  useEffect(()=>{const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node))onClose();};window.addEventListener('pointerdown',outside);window.addEventListener('resize',onClose);return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('resize',onClose);};},[onClose]);
  return <div ref={menu} className="category-context-menu" role="menu" aria-label={tr('{0} D-Day 항목 메뉴',task.title)} style={{left:x,top:y}} onContextMenu={event=>event.preventDefault()} onKeyDown={event=>{
    event.stopPropagation();if(event.key==='Escape'||event.key==='Tab'){if(event.key==='Escape')event.preventDefault();onClose();}
    if(['ArrowUp','ArrowDown','Home','End'].includes(event.key)){event.preventDefault();const buttons=Array.from(menu.current!.querySelectorAll('button')),index=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length]?.focus();}
  }}><div className="context-category-name">{task.title}</div><button role="menuitem" onClick={onEdit}>{tr('상세 편집')}</button><button role="menuitem" className="context-delete" onClick={onRemove}>{tr('D-Day에서 제외…')}</button></div>;
}

export function ConfirmDdayRemoval({task,busy,error,onCancel,onConfirm}:{task:Task;busy:boolean;error:string;onCancel:()=>void;onConfirm:()=>void}){
  const dialog=useRef<HTMLDivElement>(null);
  return <div className="overlay" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)onCancel();}}><div ref={dialog} className="dialog compact delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="dday-remove-title" aria-describedby="dday-remove-description" onKeyDown={event=>{
    event.stopPropagation();if(event.key==='Escape'&&!busy){event.preventDefault();onCancel();}
    if(event.key==='Tab'){const buttons=Array.from(dialog.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));if(!buttons.length){event.preventDefault();return;}if(event.shiftKey&&document.activeElement===buttons[0]){event.preventDefault();buttons.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===buttons.at(-1)){event.preventDefault();buttons[0]?.focus();}}
  }}><h2 id="dday-remove-title">{tr('D-Day에서 제외할까요?')}</h2><p className="delete-category-name">{task.title}</p><p id="dday-remove-description">{tr('할 일 자체와 기준일은 삭제하지 않습니다. D-Day 화면에서만 제외합니다.')}</p>{error&&<p role="alert">{error}</p>}<div className="button-row"><button className="secondary" autoFocus disabled={busy} onClick={onCancel}>{tr('취소')}</button><button className="danger-button" disabled={busy} onClick={onConfirm}>{tr('D-Day에서 제외')}</button></div></div></div>;
}
