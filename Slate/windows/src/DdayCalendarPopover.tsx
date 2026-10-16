import {useEffect,useLayoutEffect,useRef,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {t as tr,localeTag} from './i18n';
import {ddayCalendarLabel} from './ddayCalendarModel';
import type {Category,Task} from './types';

export function DdayCalendarPopover({anchor,date,kind,items,categories,colors,today,onOpen,onContext,onClose}:{anchor:HTMLElement;date:string;kind:'day'|'periods';items:Task[];categories:Category[];colors:Map<string,string>;today:string;onOpen:(id:string)=>void;onContext:(task:Task,x:number,y:number)=>void;onClose:(restoreFocus?:boolean)=>void}){
 const ref=useRef<HTMLDivElement>(null);
 const position=()=>{const el=ref.current;if(!el)return;const a=anchor.getBoundingClientRect(),box=el.getBoundingClientRect();el.style.left=`${Math.max(12,Math.min(a.left,innerWidth-box.width-12))}px`;el.style.top=`${Math.max(12,Math.min(a.bottom+6,innerHeight-box.height-12))}px`;};
 useLayoutEffect(()=>{position();ref.current?.querySelector<HTMLButtonElement>('.dday-popover-item, .dday-popover-close')?.focus({preventScroll:true});},[anchor,date,kind]);
 // Keyboard/browser focus can scroll the anchor after opening; keep the list anchored instead of dismissing it.
 useEffect(()=>{const outside=(event:PointerEvent)=>{if(!ref.current?.contains(event.target as Node))onClose();},resize=()=>onClose(),scroll=(event:Event)=>{if(!ref.current?.contains(event.target as Node))position();};window.addEventListener('pointerdown',outside);window.addEventListener('resize',resize);window.addEventListener('scroll',scroll,true);return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('resize',resize);window.removeEventListener('scroll',scroll,true);};},[onClose,anchor]);
 return createPortal(<div ref={ref} className="dday-calendar-popover dday-timeline" role="dialog" aria-label={tr(kind==='day'?'날짜별 마감 일정':'숨겨진 기간선')} style={{left:12,top:12}} onKeyDown={event=>{
  event.stopPropagation();const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')],index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  if(event.key==='Escape'){event.preventDefault();onClose(true);}
  if(['ArrowUp','ArrowDown','Home','End'].includes(event.key)){event.preventDefault();buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length]?.focus();}
  if(event.key==='Tab'&&((event.shiftKey&&index===0)||(!event.shiftKey&&index===buttons.length-1))){event.preventDefault();buttons[event.shiftKey?buttons.length-1:0]?.focus();}
 }}><div className="dday-popover-heading"><div><strong>{new Date(`${date}T12:00:00`).toLocaleDateString(localeTag(),{year:'numeric',month:'long',day:'numeric'})}</strong><small>{tr(kind==='day'?'마감 일정 {0}개':'숨겨진 기간선 {0}개',items.length)}</small></div><button type="button" className="icon-button dday-popover-close" aria-label={tr('일정 목록 닫기')} onClick={()=>onClose(true)}>×</button></div>
  <div className="dday-popover-list">{items.map(task=><button key={task.id} type="button" className={`dday-popover-item ${task.completedAt?'is-complete':''}`} style={{'--dday-item-color':colors.get(task.id)} as CSSProperties} title={`${task.title}\n${task.deadlineDate} · ${ddayCalendarLabel(task.deadlineDate!,today)}`} onClick={()=>onOpen(task.id)} onContextMenu={event=>{event.preventDefault();event.stopPropagation();onContext(task,event.clientX,event.clientY);}}><span>{task.title}</span><small>{categories.find(category=>category.id===task.categoryId)?.name} · {task.deadlineDate}</small><b>{ddayCalendarLabel(task.deadlineDate!,today)}</b></button>)}{!items.length&&<p className="hint">{tr('이 날짜에 마감하는 D-Day가 없습니다.')}</p>}</div>
 </div>,document.body);
}
