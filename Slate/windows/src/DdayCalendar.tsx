import {useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode,type CSSProperties,type KeyboardEvent,type MouseEvent} from 'react';
import {addDays} from './domain';
import {t as tr,localeTag,weekdayLabels} from './i18n';
import {DdayGroupTabs} from './DdayGroupTabs';
import {DdayCalendarPopover} from './DdayCalendarPopover';
import {calendarDateLabel,formatCalendarDate} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import {ddayCalendarColors,ddayCalendarLabel,ddayCalendarWeekLayout,ddayCalendarFocusDate,ddayWeekStart,ddayCalendarSummary,ddayUpcomingItems,validDdayItems,shiftDdayMonth,ddayCalendarModeKey,parseDdayCalendarMode,type DdayCalendarMode} from './ddayCalendarModel';
import type {Category,Task} from './types';
import './ddayCalendar.css';

type Props={tasks:Task[];allTasks:Task[];colorTasks:Task[];categories:Category[];group:string;onGroupChange:(id:string)=>void;onAdd:()=>void;addDisabled:boolean;composer:ReactNode;today:string;month:string;onMonth:(month:string)=>void;selected:string|null;onOpenTask:(id:string)=>void;onTaskContextMenu:(task:Task,x:number,y:number)=>void};
export function DdayCalendar({tasks,allTasks,colorTasks,categories,group,onGroupChange,onAdd,addDisabled,composer,today,month,onMonth,selected,onOpenTask,onTaskContextMenu}:Props){
 const dateDisplay=useCalendarDateDisplay(),[mode,setMode]=useState<DdayCalendarMode>(()=>{try{return parseDdayCalendarMode(localStorage.getItem(ddayCalendarModeKey));}catch{return 'periods';}});
 const [expanded,setExpanded]=useState(()=>{try{return sessionStorage.getItem('slate.dday.calendar-legend.v1')==='true';}catch{return false;}}),[railHidden,setRailHidden]=useState(false),[hovered,setHovered]=useState<string|null>(null);
 const [popover,setPopover]=useState<{anchor:HTMLElement;date:string;kind:'day'|'periods'}|null>(null);
 useEffect(()=>{try{localStorage.setItem(ddayCalendarModeKey,mode);}catch{}},[mode]);
 useEffect(()=>{try{sessionStorage.setItem('slate.dday.calendar-legend.v1',String(expanded));}catch{}},[expanded]);
 useEffect(()=>{setPopover(null);setHovered(null);},[month,group,mode,today]);
 const items=useMemo(()=>validDdayItems(tasks),[tasks]),colors=useMemo(()=>ddayCalendarColors(colorTasks,categories),[colorTasks,categories]);
 const [initialFocus]=useState(()=>ddayCalendarFocusDate(items,today,selected));
 const [range,setRange]=useState(()=>({start:addDays(ddayWeekStart(initialFocus),-56),count:26}));
 const scrollRef=useRef<HTMLDivElement>(null),pendingScroll=useRef<{day:string;offset:number}|null>({day:initialFocus,offset:0});
 const reportedMonth=useRef(month),previousGroup=useRef(group),initialized=useRef(false),extending=useRef(false),skipScroll=useRef(false);
 const layout=useMemo(()=>ddayCalendarWeekLayout(items,range.start,range.count,today,selected,mode==='periods'),[items,range,today,selected,mode]);
 const hasMonthItems=useMemo(()=>items.some(task=>task.deadlineDate!.startsWith(month+'-')||mode==='periods'&&(task.deadlineDate!>today?today.slice(0,7)<=month&&task.deadlineDate!.slice(0,7)>=month:task.id===selected&&task.deadlineDate!.slice(0,7)<=month&&today.slice(0,7)>=month)),[items,month,today,selected,mode]);
 const summary=useMemo(()=>ddayCalendarSummary(items,today,month),[items,today,month]),upcoming=useMemo(()=>ddayUpcomingItems(items,today),[items,today]);
 const legend=expanded?[...items].sort((a,b)=>a.deadlineDate!.localeCompare(b.deadlineDate!)||a.sortKey.localeCompare(b.sortKey)||a.id.localeCompare(b.id)):upcoming.slice(0,3),canExpand=items.length>Math.min(upcoming.length,3);
 const [year,number]=month.split('-').map(Number),highlight=hovered??selected,hoveredTask=items.find(task=>task.id===hovered);
 const reportMonth=(value:string)=>{if(reportedMonth.current!==value){reportedMonth.current=value;onMonth(value);}};
 const jumpToDate=(day:string)=>{
  pendingScroll.current={day,offset:0};setRange({start:addDays(ddayWeekStart(day),-56),count:26});
  reportMonth(day.slice(0,7));setPopover(null);setHovered(null);
 };
 const jumpToMonth=(value:string)=>jumpToDate(ddayCalendarFocusDate(items,today,selected,value));
 useLayoutEffect(()=>{
  if(!initialized.current){initialized.current=true;reportMonth(initialFocus.slice(0,7));return;}
  if(previousGroup.current!==group){previousGroup.current=group;jumpToDate(ddayCalendarFocusDate(items,today,selected));}
  else if(month!==reportedMonth.current){reportedMonth.current=month;jumpToMonth(month);}
 },[group,month,items,today,selected]);
 // Restore an exact week/pixel anchor before paint, including when earlier weeks are prepended.
 useLayoutEffect(()=>{
  const scroll=scrollRef.current,anchor=pendingScroll.current;if(!scroll||!anchor)return;
  const week=scroll.querySelector<HTMLElement>(`[data-dday-week="${ddayWeekStart(anchor.day)}"]`),weekdays=scroll.querySelector<HTMLElement>('.dday-calendar-weekdays');
  if(week){const delta=week.getBoundingClientRect().top-scroll.getBoundingClientRect().top-(weekdays?.offsetHeight??36)-scroll.clientTop+anchor.offset;skipScroll.current=Math.abs(delta)>.5;scroll.scrollTop+=delta;}
  pendingScroll.current=null;extending.current=false;
 },[range]);
 useLayoutEffect(()=>{
  const scroll=scrollRef.current;if(!scroll)return;
  const resize=()=>{scroll.style.height=`${Math.max(140,window.innerHeight-scroll.getBoundingClientRect().top-16)}px`;};
  resize();const observer=new ResizeObserver(resize);observer.observe(scroll.closest('.dday-main')!);window.addEventListener('resize',resize);
  return ()=>{observer.disconnect();window.removeEventListener('resize',resize);};
 },[]);
 const scrollCalendar=()=>{
  const scroll=scrollRef.current;if(!scroll)return;
  if(skipScroll.current){skipScroll.current=false;return;}
  const height=scroll.querySelector<HTMLElement>('.dday-calendar-week')?.offsetHeight??160;
  const index=Math.max(0,Math.min(layout.weeks.length-1,Math.floor(scroll.scrollTop/height))),week=layout.weeks[index];
  reportMonth(week.days[3].slice(0,7));setPopover(null);setHovered(null);
  if(extending.current)return;
  if(scroll.scrollTop<height*2){
   extending.current=true;pendingScroll.current={day:week.start,offset:scroll.scrollTop-index*height};
   setRange(current=>({start:addDays(current.start,-84),count:Math.min(78,current.count+12)}));
  }else if(scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<height*2){
   extending.current=true;pendingScroll.current={day:week.start,offset:scroll.scrollTop-index*height};
   setRange(current=>({start:current.count+12>78?addDays(current.start,(current.count+12-78)*7):current.start,count:Math.min(78,current.count+12)}));
  }
 };
 const closePopover=(restore=false)=>{if(restore&&popover?.anchor.isConnected)popover.anchor.focus({preventScroll:true});setPopover(null);};
 const openTask=(id:string)=>{setPopover(null);onOpenTask(id);};
 const context=(task:Task,x:number,y:number)=>{setPopover(null);onTaskContextMenu(task,x,y);};
 const title=(task:Task)=>`${task.title}\n${categories.find(c=>c.id===task.categoryId)?.name??''}\n${task.deadlineDate} · ${ddayCalendarLabel(task.deadlineDate!,today)}`;
 const contextKey=(event:KeyboardEvent<HTMLElement>,task:Task)=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();event.stopPropagation();const box=event.currentTarget.getBoundingClientRect();context(task,box.left,box.bottom);}else if(event.key==='Enter'||event.key===' ')event.stopPropagation();};
 const common=(task:Task)=>({title:title(task),'aria-label':tr('{0} · 기준일 {1} · {2}',task.title,task.deadlineDate,ddayCalendarLabel(task.deadlineDate!,today)),onClick:()=>openTask(task.id),onMouseEnter:()=>setHovered(task.id),onMouseLeave:()=>setHovered(null),onFocus:()=>setHovered(task.id),onBlur:()=>setHovered(null),onContextMenu:(event:MouseEvent<HTMLElement>)=>{event.preventDefault();event.stopPropagation();context(task,event.clientX,event.clientY);},onKeyDown:(event:KeyboardEvent<HTMLElement>)=>contextKey(event,task)});
 const popoverItems=popover?.kind==='day'?layout.deadlines.get(popover.date)??[]:layout.weeks.find(week=>week.start===popover?.date)?.hiddenPeriods??[];
 return <section className={`dday-calendar dday-timeline ${railHidden?'groups-collapsed':''}`} aria-label={tr('D-Day 전용 캘린더')}><div className="dday-layout"><div className="dday-main">
  {composer}
  <div className="dday-calendar-toolbar"><h2>{new Date(year,number-1,1,12).toLocaleDateString(localeTag(),{year:'numeric',month:'long'})}</h2><div><button className="text-button" onClick={()=>jumpToDate(today)}>{tr('오늘')}</button><button className="icon-button" aria-label={tr('D-Day 이전 달')} onClick={()=>jumpToMonth(shiftDdayMonth(month,-1))}>‹</button><button className="icon-button" aria-label={tr('D-Day 다음 달')} onClick={()=>jumpToMonth(shiftDdayMonth(month,1))}>›</button><button className="dday-category-toggle" type="button" aria-expanded={!railHidden} aria-label={tr(railHidden?'카테고리 필터 표시':'카테고리 필터 숨기기')} onClick={()=>setRailHidden(!railHidden)}>{tr('카테고리')}</button></div></div>
  <div className="dday-calendar-summary" aria-label={tr('D-Day 일정 요약')}><span>{tr('오늘 마감 {0}개',summary.today)}</span><span>{tr('7일 이내 {0}개',summary.week)}</span><span>{tr('이 달 {0}개',summary.month)}</span><span>{tr('전체 {0}개',summary.total)}</span></div>
  <div className="dday-calendar-modes" role="group" aria-label={tr('캘린더 표시 방식')}>{(['periods','deadlines'] as const).map(value=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>setMode(value)}>{tr(value==='periods'?'기간선 + 마감일':'마감일만')}</button>)}</div>
  <div className="dday-calendar-legend" aria-label={tr('D-Day 기준일로 이동')}>{legend.map(task=><button key={task.id} className={`dday-calendar-key ${selected===task.id?'selected':''}`} style={{'--dday-item-color':colors.get(task.id)} as CSSProperties} aria-label={tr('{0} 기준일 달로 이동',task.title)} title={title(task)} onClick={()=>jumpToDate(task.deadlineDate!)}><i aria-hidden="true"/><span>{task.title}</span><small>{formatCalendarDate(task.deadlineDate!,dateDisplay.format,localeTag())} · {ddayCalendarLabel(task.deadlineDate!,today)}</small></button>)}{canExpand&&<button type="button" className="dday-legend-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?tr('접기'):tr('전체 {0}개 펼치기',items.length)}</button>}</div>
  <div className="dday-calendar-focus-info" aria-live="polite">{hoveredTask?title(hoveredTask):tr('기간선은 오늘부터 기준일까지의 날짜 구간입니다.')}</div>
  <div className="dday-calendar-scroll" ref={scrollRef} onScroll={scrollCalendar} tabIndex={0} role="region" aria-label={tr('D-Day 전용 캘린더')}><div id="dday-calendar-grid" className="dday-calendar-grid" role="group" aria-label={tr('D-Day 달력 날짜와 기간')}>
   <div className="dday-calendar-weekdays">{weekdayLabels(true).map((day,index)=><span key={index} className={index>=5?'weekend':''}>{day}</span>)}</div>
   {layout.weeks.map(week=><div className="dday-calendar-week" key={week.start} data-dday-week={week.start}>
    <div className="dday-calendar-days">{week.days.map((day,index)=>{const deadlines=layout.deadlines.get(day)??[];return <div key={day} data-dday-date={day} className={`dday-calendar-day ${day.slice(0,7)!==month?'outside':''} ${day===today?'today':''} ${index>=5?'weekend':''}`}>
     <button type="button" className="dday-day-open" aria-label={tr('{0} 마감 일정 보기',day)} onClick={event=>setPopover({anchor:event.currentTarget,date:day,kind:'day'})}/><time dateTime={day} aria-label={day} aria-current={day===today?'date':undefined}>{day.endsWith('-01')?new Date(day+'T12:00:00').toLocaleDateString(localeTag(),{month:'short',day:'numeric',...(day.endsWith('-01-01')?{year:'numeric' as const}:{})}):Number(day.slice(-2))}</time>
     <div className="dday-day-deadlines">{deadlines.slice(0,2).map(task=><button {...common(task)} type="button" key={task.id} data-task-id={task.id} data-dday-bar={task.id} data-dday-deadline={task.id} className={`dday-deadline-chip ${day===today?'due-today':''} ${task.deadlineDate!<today?'past':''} ${task.completedAt?'is-complete':''} ${selected===task.id?'selected':''} ${highlight===task.id?'highlighted':''}`} style={{'--dday-item-color':colors.get(task.id)} as CSSProperties}><span>{task.title}</span><small>{ddayCalendarLabel(task.deadlineDate!,today)}</small></button>)}{deadlines.length>2&&<button type="button" className="dday-deadline-more" aria-label={tr('{0} 마감 일정 {1}개 모두 보기',day,deadlines.length)} onClick={event=>setPopover({anchor:event.currentTarget,date:day,kind:'day'})}>{tr('+{0}건',deadlines.length-2)}</button>}</div>
    </div>;})}</div>
    <div className="dday-calendar-bars">{week.segments.map(segment=>{const task=segment.task;return <button {...common(task)} type="button" key={task.id} data-task-id={task.id} data-dday-bar={task.id} data-dday-period={task.id} data-lane={segment.lane} data-range-start={segment.start} data-range-end={segment.end} className={`dday-calendar-bar ${segment.starts?'range-start':'continues-before'} ${segment.ends?'range-end':'continues-after'} ${segment.past?'past':''} ${task.completedAt?'is-complete':''} ${selected===task.id?'selected':''} ${highlight===task.id?'highlighted':''}`} style={{gridColumn:`${segment.column+1} / span ${segment.span}`,gridRow:segment.lane+1,'--dday-item-color':colors.get(task.id),'--period-start':segment.starts?`${50/segment.span}%`:'0px','--period-end':segment.ends?`${50/segment.span}%`:'0px'} as CSSProperties}>{segment.deadline&&<b className={segment.past?'deadline-at-start':'deadline-at-end'} aria-hidden="true"/>}</button>;})}</div>
    {week.hiddenPeriods.length>0&&<button className="dday-period-more" type="button" aria-label={tr('{0} 주의 숨겨진 기간선 {1}개 보기',week.start,week.hiddenPeriods.length)} onClick={event=>setPopover({anchor:event.currentTarget,date:week.start,kind:'periods'})}>{tr('기간선 +{0}개',week.hiddenPeriods.length)}</button>}
   </div>)}
  </div></div>
  {!hasMonthItems&&<p className="dday-calendar-no-period">{tr('이 달의 D-Day가 없습니다.')}</p>}
 </div><DdayGroupTabs tasks={allTasks} categories={categories} group={group} onChange={onGroupChange} controls="dday-calendar-grid" onAdd={onAdd} addDisabled={addDisabled}/></div>
 {popover&&<DdayCalendarPopover {...popover} items={popoverItems} categories={categories} colors={colors} today={today} onOpen={openTask} onContext={context} onClose={closePopover}/>}
 </section>;
}
