import {useEffect,useRef,useState} from 'react';
import {t as tr} from './i18n';
import {ddayRangeTabsKey,parseDdayRangeTabs,validRangeDate,validRangeDays,type DdayRange,type DdayRangeTab} from './ddayRange';

export function DdayRangeControl({range,today,hiddenCount,onChange}:{range:DdayRange;today:string;hiddenCount:number;onChange:(range:DdayRange)=>void}){
 const [savedTabs,setSavedTabs]=useState<DdayRangeTab[]>(()=>{try{return parseDdayRangeTabs(localStorage.getItem(ddayRangeTabsKey),today);}catch{return [];}});
 const [adding,setAdding]=useState(false),[name,setName]=useState(''),[kind,setKind]=useState<'days'|'custom'>('days'),[days,setDays]=useState('60'),[until,setUntil]=useState(today),[error,setError]=useState('');
 const nameInput=useRef<HTMLInputElement>(null),addButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(adding)nameInput.current?.focus();},[adding]);
 const builtin=[{id:'all',name:tr('전체 기간')},{id:'30',name:tr('앞으로 30일')},{id:'90',name:tr('앞으로 90일')},{id:'365',name:tr('앞으로 1년')}];
 const tabs:DdayRangeTab[]=[...builtin.map(tab=>({...tab,range:{mode:tab.id as DdayRange['mode'],until:range.until}})),...savedTabs];
 // Keep a previously chosen fixed date visible when upgrading from the dropdown.
 const selected=(range.mode==='custom'||range.mode==='days')?range.tabId??range.mode:range.mode;
 if((range.mode==='custom'||range.mode==='days')&&!tabs.some(tab=>tab.id===selected))tabs.push({id:selected,name:range.mode==='custom'?range.until:tr('앞으로 {0}일',range.days!),range});
 const valid=kind==='days'?validRangeDays(Number(days)):validRangeDate(until)&&until>=today;
 const cancel=()=>{setAdding(false);setError('');addButton.current?.focus();};
 return <div className="dday-range-toolbar">
  <div className="dday-range-control"><span className="dday-range-label">{tr('보기 기간')}</span><div className="dday-range-tabs" role="tablist" aria-label={tr('D-Day 보기 기간')} onKeyDown={event=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
   event.preventDefault();event.stopPropagation();const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')],index=buttons.indexOf(document.activeElement as HTMLButtonElement),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;
   buttons[next]?.focus();buttons[next]?.click();
  }}>{tabs.map(tab=><button key={tab.id} type="button" role="tab" tabIndex={selected===tab.id?0:-1} aria-selected={selected===tab.id} aria-controls="dday-timeline-rows" title={tab.range.mode==='custom'?tab.range.until:undefined} onClick={()=>onChange(tab.range)}>{tab.name}</button>)}</div>
   <button ref={addButton} type="button" className="dday-range-add" aria-expanded={adding} aria-controls="dday-range-create" onClick={()=>{setAdding(!adding);setError('');}}><span aria-hidden="true">＋</span>{tr('기간 추가')}</button>
   {range.mode!=='all'&&<small>{tr('범위 밖 {0}개',hiddenCount)}</small>}
  </div>
  {adding&&<form id="dday-range-create" className="dday-range-create" aria-label={tr('사용자 지정 기간')} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel();}}} onSubmit={event=>{
   event.preventDefault();if(!valid)return;
   const id=crypto.randomUUID(),newRange:DdayRange=kind==='days'?{mode:'days',days:Number(days),until:today,tabId:id}:{mode:'custom',until,tabId:id};
   const label=name.trim()||(kind==='days'?tr('앞으로 {0}일',Number(days)):until),next=[...savedTabs,{id,name:label,range:newRange}];
   try{localStorage.setItem(ddayRangeTabsKey,JSON.stringify(next));}catch{setError(tr('기간을 저장하지 못했습니다. 다시 시도해 주세요.'));return;}
   setSavedTabs(next);setName('');setAdding(false);setError('');onChange(newRange);
  }}>
   <label>{tr('탭 이름')}<input ref={nameInput} value={name} maxLength={32} placeholder={tr('선택 사항')} onChange={event=>setName(event.target.value)}/></label>
   <label>{tr('기간 방식')}<select aria-label={tr('기간 방식')} value={kind} onChange={event=>setKind(event.target.value as 'days'|'custom')}><option value="days">{tr('오늘부터 일수')}</option><option value="custom">{tr('종료 날짜')}</option></select></label>
   {kind==='days'?<label>{tr('일수')}<input type="number" min="1" max="36500" step="1" value={days} onChange={event=>setDays(event.target.value)} required/></label>:<label>{tr('종료 날짜')}<input type="date" min={today} value={until} onChange={event=>setUntil(event.target.value)} required/></label>}
   <button type="submit" className="dday-range-save" disabled={!valid}>{tr('탭 추가')}</button><button type="button" onClick={cancel}>{tr('취소')}</button>
   {error&&<span role="alert">{error}</span>}
  </form>}
 </div>;
}
