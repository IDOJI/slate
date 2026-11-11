import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {localeTag,t as tr,weekdayLabels} from './i18n';
import {pickerDay,pickerKeyDate,pickerMonth,validPickerDate} from './taskDatePickerModel';
import './task-date-picker.css';

export function TaskDatePicker({taskId,title,initialDate,today,anchor,onSave,onClose}:{taskId:string;title:string;initialDate:string|null;today:string;anchor:HTMLElement|null;onSave:(day:string)=>Promise<void>;onClose:()=>void}){
  const [day,setDay]=useState(initialDate&&validPickerDate(initialDate)?initialDate:today),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const ref=useRef<HTMLDivElement>(null),pending=useRef(false),opener=useRef(document.activeElement),description=useId();
  const month=day.slice(0,7),first=`${month}-01`,offset=(new Date(`${first}T12:00:00`).getDay()+6)%7;
  const position=()=>{const el=ref.current;if(!el)return;const box=el.getBoundingClientRect(),a=anchor?.isConnected?anchor.getBoundingClientRect():null;
    el.style.left=`${Math.max(8,Math.min(a?a.left+a.width/2-box.width/2:(innerWidth-box.width)/2,innerWidth-box.width-8))}px`;
    el.style.top=`${Math.max(8,Math.min(a?a.bottom+6:(innerHeight-box.height)/2,innerHeight-box.height-8))}px`;};
  useLayoutEffect(()=>{position();if(!busy)ref.current?.querySelector<HTMLButtonElement>('[data-picker-day][tabindex="0"]')?.focus({preventScroll:true});},[day,busy]);
  useEffect(()=>{
    const background=[...document.body.children].filter((el):el is HTMLElement=>el instanceof HTMLElement&&el!==ref.current?.parentElement).map(el=>({el,inert:el.inert}));background.forEach(({el})=>{el.inert=true;});
    const reposition=()=>position();window.addEventListener('resize',reposition);window.addEventListener('scroll',reposition,true);
    return()=>{window.removeEventListener('resize',reposition);window.removeEventListener('scroll',reposition,true);background.forEach(({el,inert})=>{el.inert=inert;});
      const row=document.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(taskId)}"][tabindex]`);
      const target=row??(opener.current instanceof HTMLElement&&opener.current.isConnected&&opener.current!==document.body?opener.current:null)??document.querySelector<HTMLElement>('[data-global-action][aria-current="page"]');target?.focus({preventScroll:true});};
  },[]);
  const save=async(value:string)=>{if(pending.current)return;pending.current=true;setBusy(true);setError('');try{await onSave(value);onClose();}catch(issue){setError(issue instanceof Error?tr(issue.message):String(issue));}finally{pending.current=false;setBusy(false);}};
  return createPortal(<div className="task-date-picker-layer" onMouseDown={event=>{if(event.button===0&&event.target===event.currentTarget&&!pending.current)onClose();}}>
    <div ref={ref} className="task-date-picker" role="dialog" aria-modal="true" aria-label={tr('예정일 선택')} aria-describedby={description} aria-busy={busy} onKeyDown={event=>{
      event.stopPropagation();if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;
      if(event.key==='Escape'){event.preventDefault();if(!pending.current)onClose();return;}
      if(event.key==='Tab'){const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter(button=>button.tabIndex===0);const index=buttons.indexOf(document.activeElement as HTMLButtonElement);if(event.shiftKey&&index<=0){event.preventDefault();buttons.at(-1)?.focus();}else if(!event.shiftKey&&(index<0||index===buttons.length-1)){event.preventDefault();buttons[0]?.focus();}return;}
      if(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
      const next=pickerKeyDate(day,event.key);if(next){event.preventDefault();if(!pending.current)setDay(next);return;}
      if(event.key==='Enter'&&event.target instanceof HTMLElement&&event.target.hasAttribute('data-picker-day')){event.preventDefault();if(!event.repeat)void save(day);}
    }}>
      <div className="task-date-picker-heading"><div><strong>{tr('예정일 선택')}</strong><span title={title}>{title}</span></div><button type="button" className="icon-button" aria-label={tr('날짜 선택 취소')} disabled={busy} onClick={onClose}>×</button></div>
      <div className="task-date-picker-month"><button type="button" className="icon-button" aria-label={tr('이전 달')} disabled={busy||month==='0001-01'} onClick={()=>setDay(pickerMonth(day,-1))}>‹</button><strong aria-live="polite">{new Date(`${first}T12:00:00`).toLocaleDateString(localeTag(),{year:'numeric',month:'long'})}</strong><button type="button" className="icon-button" aria-label={tr('다음 달')} disabled={busy||month==='9999-12'} onClick={()=>setDay(pickerMonth(day,1))}>›</button></div>
      <div className="task-date-picker-grid" role="grid" aria-label={tr('예정일')}>
        <div role="row">{weekdayLabels(true).map((label,index)=><span role="columnheader" key={index}>{label}</span>)}</div>
        {Array.from({length:6},(_,week)=><div role="row" key={week}>{Array.from({length:7},(_,weekday)=>{const value=pickerDay(first,week*7+weekday-offset);return <span role="gridcell" aria-selected={value===day} key={weekday}>{value?<button type="button" data-picker-day={value} tabIndex={value===day?0:-1} disabled={busy} aria-label={new Date(`${value}T12:00:00`).toLocaleDateString(localeTag(),{year:'numeric',month:'long',day:'numeric',weekday:'long'})} aria-current={value===today?'date':undefined} className={`${value.slice(0,7)!==month?'outside ':''}${value===day?'chosen':''}`} onClick={()=>{setDay(value);void save(value);}}>{Number(value.slice(-2))}</button>:null}</span>;})}</div>)}
      </div>
      <div className="task-date-picker-actions"><button type="button" className="text-button" disabled={busy} onClick={()=>setDay(today)}>{tr('오늘')}</button><button type="button" className="primary" disabled={busy} onClick={()=>void save(day)}>{tr(busy?'저장 중…':'선택')}</button></div>
      <p className="hint" id={description}>{tr('← → 하루 · ↑ ↓ 일주일 · Enter 선택 · Esc 취소')}</p>
      {error&&<p className="inline-error" role="alert">{error}</p>}
    </div>
  </div>,document.body);
}
