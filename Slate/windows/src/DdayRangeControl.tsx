import {useEffect,useRef,useState} from 'react';
import {t as tr} from './i18n';
import {ddayRangeTabsKey,ddayRangeNamesKey,parseDdayRangeNames,parseDdayRangeTabs,sortDdayRangeTabs,validRangeDate,validRangeDays,type DdayRange,type DdayRangeTab} from './ddayRange';

export function DdayRangeControl({range,today,hiddenCount,onChange,displayRange}:{range:DdayRange;today:string;hiddenCount:number;onChange:(range:DdayRange)=>void;displayRange?:{start:string;end:string}}){
 const [savedTabs,setSavedTabs]=useState<DdayRangeTab[]>(()=>{try{return parseDdayRangeTabs(localStorage.getItem(ddayRangeTabsKey),today);}catch{return [];}});
 const [names,setNames]=useState<Record<string,string>>(()=>{try{return parseDdayRangeNames(localStorage.getItem(ddayRangeNamesKey));}catch{return {};}});
 const [renaming,setRenaming]=useState<{id:string;name:string}|null>(null);
 const [adding,setAdding]=useState(false),[name,setName]=useState(''),[kind,setKind]=useState<'days'|'custom'>('days'),[days,setDays]=useState('60'),[until,setUntil]=useState(today),[error,setError]=useState('');
 const nameInput=useRef<HTMLInputElement>(null),renameInput=useRef<HTMLInputElement>(null),tabList=useRef<HTMLDivElement>(null),addButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(adding)nameInput.current?.focus();},[adding]);
 useEffect(()=>{if(renaming){renameInput.current?.focus();renameInput.current?.select();}},[renaming?.id]);
 const builtin=[{id:'all',name:tr('전체 기간')},{id:'30',name:'D-30'},{id:'90',name:'D-90'},{id:'365',name:'D-365'}];
 const available:DdayRangeTab[]=[...builtin.map(tab=>({...tab,range:{mode:tab.id as DdayRange['mode'],until:range.until}})),...savedTabs];
 // Keep a previously chosen fixed date visible when upgrading from the dropdown.
 const selected=(range.mode==='custom'||range.mode==='days')?range.tabId??range.mode:range.mode;
 if((range.mode==='custom'||range.mode==='days')&&!available.some(tab=>tab.id===selected))available.push({id:selected,name:range.mode==='custom'?range.until:`D-${range.days!}`,range});
 const tabs=sortDdayRangeTabs(available,today).map(tab=>({...tab,name:Object.hasOwn(names,tab.id)?names[tab.id]:tab.name}));
 const startRename=(tab:DdayRangeTab)=>{setAdding(false);setError('');setRenaming({id:tab.id,name:tab.name});};
 const focusTab=(id:string)=>[...tabList.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')??[]].find(button=>button.dataset.rangeTabId===id)?.focus();
 const cancelRename=()=>{const id=renaming?.id;setRenaming(null);setError('');if(id)focusTab(id);};
 const valid=kind==='days'?validRangeDays(Number(days)):validRangeDate(until)&&until>=today;
 const cancel=()=>{setAdding(false);setError('');addButton.current?.focus();};
 return <div className="dday-range-toolbar">
  <div className="dday-range-control"><span className="dday-range-label">{tr('보기 기간')}</span><div ref={tabList} className="dday-range-tabs" role="tablist" aria-label={tr('D-Day 보기 기간')} onKeyDown={event=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
   event.preventDefault();event.stopPropagation();const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')],index=buttons.indexOf(document.activeElement as HTMLButtonElement),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;
   buttons[next]?.focus();buttons[next]?.click();
  }}>{tabs.map(tab=><button key={tab.id} data-range-tab-id={tab.id} type="button" role="tab" tabIndex={selected===tab.id?0:-1} aria-selected={selected===tab.id} aria-controls="dday-timeline-rows" title={`${tab.range.mode==='custom'?tab.range.until+' · ':''}${tr('더블클릭 또는 우클릭하여 탭 이름 변경')}`} onClick={()=>onChange(tab.range)} onDoubleClick={()=>startRename(tab)} onContextMenu={event=>{event.preventDefault();event.stopPropagation();startRename(tab);}} onKeyDown={event=>{if(event.key==='F2'||event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();event.stopPropagation();startRename(tab);}}}>{tab.name}</button>)}</div>
   <button type="button" className="dday-range-rename" aria-label={tr('선택한 기간 이름 변경')} title={tr('선택한 기간 이름 변경')} onClick={()=>{const tab=tabs.find(tab=>tab.id===selected);if(tab)startRename(tab);}}><span aria-hidden="true">✎</span></button>
   <button ref={addButton} type="button" className="dday-range-add" aria-expanded={adding} aria-controls="dday-range-create" onClick={()=>{setRenaming(null);setAdding(!adding);setError('');}}><span aria-hidden="true">＋</span>{tr('기간 추가')}</button>
   {range.mode!=='all'&&<small>{tr('범위 밖 {0}개',hiddenCount)}</small>}
   {displayRange&&<span className="dday-auto-range" aria-label={tr('자동 표시 범위: {0} ~ {1}',displayRange.start,displayRange.end)} title={tr('현재 탭의 D-Day 날짜에 맞춰 눈금을 자동 조절합니다.')}><span>{tr('자동 범위')}</span><time dateTime={displayRange.start}>{displayRange.start.slice(5)}</time><span aria-hidden="true">→</span><time dateTime={displayRange.end}>{displayRange.end.slice(5)}</time></span>}
  </div>
  {adding&&<form id="dday-range-create" className="dday-range-create" aria-label={tr('사용자 지정 기간')} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel();}}} onSubmit={event=>{
   event.preventDefault();if(!valid)return;
   const id=crypto.randomUUID(),newRange:DdayRange=kind==='days'?{mode:'days',days:Number(days),until:today,tabId:id}:{mode:'custom',until,tabId:id};
   const label=name.trim()||(kind==='days'?`D-${Number(days)}`:until),next=[...savedTabs,{id,name:label,range:newRange}];
   try{localStorage.setItem(ddayRangeTabsKey,JSON.stringify(next));}catch{setError(tr('기간을 저장하지 못했습니다. 다시 시도해 주세요.'));return;}
   setSavedTabs(next);setName('');setAdding(false);setError('');onChange(newRange);
  }}>
   <label>{tr('탭 이름')}<input ref={nameInput} value={name} maxLength={32} placeholder={tr('선택 사항')} onChange={event=>setName(event.target.value)}/></label>
   <label>{tr('기간 방식')}<select aria-label={tr('기간 방식')} value={kind} onChange={event=>setKind(event.target.value as 'days'|'custom')}><option value="days">{tr('오늘부터 일수')}</option><option value="custom">{tr('종료 날짜')}</option></select></label>
   {kind==='days'?<label>{tr('일수')}<input type="number" min="1" max="36500" step="1" value={days} onChange={event=>setDays(event.target.value)} required/></label>:<label>{tr('종료 날짜')}<input type="date" min={today} value={until} onChange={event=>setUntil(event.target.value)} required/></label>}
   <button type="submit" className="dday-range-save" disabled={!valid}>{tr('탭 추가')}</button><button type="button" onClick={cancel}>{tr('취소')}</button>
   {error&&<span role="alert">{error}</span>}
  </form>}
  {renaming&&<form className="dday-range-create" aria-label={tr('기간 이름 변경')} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancelRename();}}} onSubmit={event=>{
   event.preventDefault();const label=renaming.name.trim();if(!label)return;
   const next={...names,[renaming.id]:label};try{localStorage.setItem(ddayRangeNamesKey,JSON.stringify(next));}catch{setError(tr('기간을 저장하지 못했습니다. 다시 시도해 주세요.'));return;}
   const id=renaming.id;setNames(next);setRenaming(null);setError('');focusTab(id);
  }}><label>{tr('탭 이름')}<input ref={renameInput} value={renaming.name} maxLength={32} onChange={event=>setRenaming({...renaming,name:event.target.value})}/></label><button type="submit" className="dday-range-save" disabled={!renaming.name.trim()}>{tr('저장')}</button><button type="button" onClick={cancelRename}>{tr('취소')}</button>{error&&<span role="alert">{error}</span>}</form>}
 </div>;
}
