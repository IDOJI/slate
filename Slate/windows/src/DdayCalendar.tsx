import type {ReactNode,CSSProperties} from 'react';
import {t as tr,localeTag,weekdayLabels} from './i18n';
import {DdayGroupTabs} from './DdayGroupTabs';
import {calendarDateLabel,formatCalendarDate} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import {ddayCalendarColors,ddayCalendarLabel,ddayCalendarLayout,shiftDdayMonth} from './ddayCalendarModel';
import type {Category,Task} from './types';
import './ddayCalendar.css';

export function DdayCalendar({tasks,allTasks,colorTasks,categories,group,onGroupChange,onAdd,addDisabled,composer,today,month,onMonth,selected,onOpenTask,onTaskContextMenu}:{tasks:Task[];allTasks:Task[];colorTasks:Task[];categories:Category[];group:string;onGroupChange:(id:string)=>void;onAdd:()=>void;addDisabled:boolean;composer:ReactNode;today:string;month:string;onMonth:(month:string)=>void;selected:string|null;onOpenTask:(id:string)=>void;onTaskContextMenu:(task:Task,x:number,y:number)=>void}){
  const dateDisplay=useCalendarDateDisplay(),colors=ddayCalendarColors(colorTasks),layout=ddayCalendarLayout(tasks,month,today),[year,number]=month.split('-').map(Number);
  return <section className="dday-calendar dday-timeline" aria-label={tr('D-Day 전용 캘린더')}><div className="dday-layout"><div className="dday-main">
    {composer}
    <div className="dday-calendar-toolbar"><h2>{new Date(year,number-1,1,12).toLocaleDateString(localeTag(),{year:'numeric',month:'long'})}</h2><div><button className="text-button" onClick={()=>onMonth(today.slice(0,7))}>{tr('오늘')}</button><button className="icon-button" aria-label={tr('D-Day 이전 달')} onClick={()=>onMonth(shiftDdayMonth(month,-1))}>‹</button><button className="icon-button" aria-label={tr('D-Day 다음 달')} onClick={()=>onMonth(shiftDdayMonth(month,1))}>›</button></div></div>
    <p className="dday-calendar-hint">{tr('오늘부터 기준일까지 같은 색으로 이어집니다. 기준일이 지난 항목은 점선으로 표시합니다.')}</p>
    <div className="dday-calendar-legend" aria-label={tr('D-Day 기준일로 이동')}>{tasks.map(task=><button key={task.id} className={`dday-calendar-key ${selected===task.id?'selected':''}`} style={{'--dday-item-color':colors.get(task.id)} as CSSProperties} aria-label={tr('{0} 기준일 달로 이동',task.title)} title={`${task.title}\n${calendarDateLabel(task.deadlineDate!,dateDisplay,localeTag())}`} onClick={()=>onMonth(task.deadlineDate!.slice(0,7))}><i aria-hidden="true"/><span>{task.title}</span><small>{formatCalendarDate(task.deadlineDate!,dateDisplay.format,localeTag())} · {ddayCalendarLabel(task.deadlineDate!,today)}</small></button>)}</div>
    <div className="dday-calendar-scroll"><div id="dday-calendar-grid" className="dday-calendar-grid" role="group" aria-label={tr('D-Day 달력 날짜와 기간')} style={{'--dday-lanes':layout.lanes} as CSSProperties}>
      <div className="dday-calendar-weekdays">{weekdayLabels(true).map((day,index)=><span key={index} className={index>=5?'weekend':''}>{day}</span>)}</div>
      {layout.weeks.map(week=><div className="dday-calendar-week" key={week.start} style={{'--dday-lanes':Math.max(2,week.segments.length)} as CSSProperties}>
        <div className="dday-calendar-days">{week.days.map((day,index)=><div key={day} data-dday-date={day} className={`dday-calendar-day ${day.slice(0,7)!==month?'outside':''} ${day===today?'today':''} ${index>=5?'weekend':''}`}><time dateTime={day} aria-label={day} aria-current={day===today?'date':undefined}>{Number(day.slice(-2))}</time></div>)}</div>
        <div className="dday-calendar-bars">{week.segments.map((segment,index)=>{
          const task=segment.task,label=ddayCalendarLabel(task.deadlineDate!,today),category=categories.find(category=>category.id===task.categoryId);
          return <button type="button" key={task.id} data-task-id={task.id} data-dday-bar={task.id} data-range-start={segment.start} data-range-end={segment.end} className={`dday-calendar-bar ${segment.starts?'range-start':'continues-before'} ${segment.ends?'range-end':'continues-after'} ${segment.deadline?'contains-deadline':''} ${segment.past?'past':''} ${task.completedAt?'is-complete':''} ${selected===task.id?'selected':''}`} style={{gridColumn:`${segment.column+1} / span ${segment.span}`,gridRow:index+1,'--dday-item-color':colors.get(task.id)} as CSSProperties} aria-label={tr('{0} · 기준일 {1} · {2}',task.title,task.deadlineDate,label)} title={`${task.title}\n${category?.name??''}\n${task.deadlineDate} · ${label}`} onClick={()=>onOpenTask(task.id)} onContextMenu={event=>{event.preventDefault();event.stopPropagation();onTaskContextMenu(task,event.clientX,event.clientY);}} onKeyDown={event=>{
            if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();event.stopPropagation();const box=event.currentTarget.getBoundingClientRect();onTaskContextMenu(task,box.left,box.bottom);}else if(event.key==='Enter'||event.key===' ')event.stopPropagation();
          }}><span>{task.title}</span>{segment.deadline&&<b className={segment.past?'deadline-at-start':'deadline-at-end'} aria-hidden="true"/>}</button>;
        })}</div>
      </div>)}
    </div></div>
    {!layout.items.length&&<p className="dday-calendar-no-period">{tr('이 달에 이어지는 D-Day 기간이 없습니다. 위 항목을 누르면 기준일의 달로 이동합니다.')}</p>}
  </div><DdayGroupTabs tasks={allTasks} categories={categories} group={group} onChange={onGroupChange} controls="dday-calendar-grid" onAdd={onAdd} addDisabled={addDisabled}/></div></section>;
}
