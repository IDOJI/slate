import {t as tr,localeTag} from './i18n';
import {formatCalendarDate} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import {DdayGroupTabs} from './DdayGroupTabs';
import type {ReactNode,CSSProperties} from 'react';
import {addDays,dayDifference} from './domain';
import {timelineScale} from './ddayTimeline';
import type {Category,Task} from './types';
import './ddayTimeline.css';
import {DdayRangeControl} from './DdayRangeControl';
import type {DdayRange} from './ddayRange';
export function DdayTimeline({tasks,allTasks,rangeTasks,range,hiddenCount,onRangeChange,categories,group,onGroupChange,onAdd,addDisabled,composer,today,renderTask,onTaskContextMenu}:{tasks:Task[];allTasks:Task[];rangeTasks:Task[];range:DdayRange;hiddenCount:number;onRangeChange:(range:DdayRange)=>void;categories:Category[];group:string;onGroupChange:(id:string)=>void;onAdd:()=>void;addDisabled:boolean;composer:ReactNode;today:string;renderTask:(task:Task)=>ReactNode;onTaskContextMenu:(task:Task,x:number,y:number)=>void}){
 const dateDisplay=useCalendarDateDisplay(),scale=timelineScale(tasks,today),stableCategories=[...categories].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
 const color=(id:string)=>`var(--timeline-group-${Math.max(0,stableCategories.findIndex(c=>c.id===id))%12})`;
 return <section className="dday-timeline" aria-label={tr("D-Day 타임라인")} data-axis-start={addDays(today,scale.min)} data-axis-end={addDays(today,scale.max)}><div className="dday-layout"><div className="dday-main"><DdayRangeControl range={range} today={today} hiddenCount={hiddenCount} onChange={onRangeChange} displayRange={{start:addDays(today,scale.min),end:addDays(today,scale.max)}}/>{composer}<div className="dday-axis"><span className="timeline-today" style={{left:`${scale.zero}%`}}>{tr("오늘 · ")}{today.slice(5)}</span>{scale.ticks.map(t=><span className="timeline-tick" data-day-offset={t.days} key={t.days} style={{left:`${t.position}%`}}>{t.date.slice(5)}<small>{t.days===0?`0 · ${tr("오늘")}`:t.days>0?tr("+{0}일", t.days):tr("{0}일", t.days)}</small></span>)}</div><div id="dday-timeline-rows" role="tabpanel" aria-label={tr("타임라인 항목")}>
 {tasks.map(task=>{const days=dayDifference(task.deadlineDate!,today),end=scale.position(days),label=days===0?'D-Day':days>0?`D-${days}`:`D+${-days}`;return <div key={task.id} className={`timeline-entry ${days<0?'past':''} ${task.completedAt?'is-complete':''}`} style={{'--timeline-group-color':color(task.categoryId)} as CSSProperties} title={`${task.title}\n${task.deadlineDate}`} onContextMenu={event=>{event.preventDefault();event.stopPropagation();onTaskContextMenu(task,event.clientX,event.clientY);}}>
  {renderTask(task)}<div className="timeline-chart"><div className="timeline-track" role="img" aria-label={`${task.title}: ${task.deadlineDate}, ${days===0?tr("오늘 D-Day"):days>0?tr("{0}일 남음", days):tr("{0}일 지남", -days)}`}><i className="timeline-origin" style={{left:`${scale.zero}%`}}/><div className="timeline-span" style={{left:`${Math.min(scale.zero,end)}%`,width:`${Math.abs(end-scale.zero)}%`}}/><span className="timeline-end" style={{left:`${end}%`}}><b/></span></div><div className="timeline-values"><strong>{label}</strong><time dateTime={task.deadlineDate!}>{formatCalendarDate(task.deadlineDate!,dateDisplay.format,localeTag())}</time></div></div>
 </div>;})}
 </div>{!tasks.length&&range.mode!=='all'&&hiddenCount>0&&<div className="dday-range-empty" role="status">{tr('선택한 기간의 D-Day가 없습니다.')}<button type="button" onClick={()=>onRangeChange({mode:'all',until:range.until})}>{tr('전체 기간 보기')}</button></div>}</div><DdayGroupTabs tasks={allTasks} countTasks={rangeTasks} categories={categories} group={group} onChange={onGroupChange} controls="dday-timeline-rows" onAdd={onAdd} addDisabled={addDisabled}/></div></section>;
}
