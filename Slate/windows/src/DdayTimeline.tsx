import {t as tr,localeTag} from './i18n';
import type {ReactNode,CSSProperties} from 'react';
import {dayDifference} from './domain';
import {timelineScale} from './ddayTimeline';
import type {Category,Task} from './types';
import './ddayTimeline.css';
export function DdayTimeline({tasks,allTasks,categories,group,onGroupChange,today,renderTask}:{tasks:Task[];allTasks:Task[];categories:Category[];group:string;onGroupChange:(id:string)=>void;today:string;renderTask:(task:Task)=>ReactNode}){
 const scale=timelineScale(allTasks,today),stableCategories=[...categories].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
 const color=(id:string)=>`var(--timeline-group-${Math.max(0,stableCategories.findIndex(c=>c.id===id))%12})`;
 const groups=categories.filter(c=>allTasks.some(task=>task.categoryId===c.id)).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
 return <section className="dday-timeline" aria-label={tr("D-Day 타임라인")}><div className="timeline-group-tabs" role="tablist" aria-label={tr("타임라인 그룹")} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const tabs=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')],index=tabs.indexOf(document.activeElement as HTMLButtonElement),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;tabs[next]?.focus();tabs[next]?.click();}}>
  <button type="button" role="tab" tabIndex={group==='all'?0:-1} aria-selected={group==='all'} aria-controls="dday-timeline-rows" onClick={()=>onGroupChange('all')}>{tr("전체")}<small>{allTasks.length}</small></button>
  {groups.map(category=><button key={category.id} type="button" role="tab" tabIndex={group===category.id?0:-1} aria-selected={group===category.id} aria-controls="dday-timeline-rows" style={{'--timeline-group-color':color(category.id)} as CSSProperties} onClick={()=>onGroupChange(category.id)}>{category.name}<small>{allTasks.filter(task=>task.categoryId===category.id).length}</small></button>)}
 </div><div className="dday-axis"><span className="timeline-today" style={{left:`${scale.zero}%`}}>{tr("오늘 · ")}{today.slice(5)}</span>{scale.ticks.map(t=><span className="timeline-tick" key={t.days} style={{left:`${t.position}%`}}>{t.date.slice(5)}<small>{t.days===0?tr("오늘"):t.days>0?tr("+{0}일", t.days):tr("{0}일", t.days)}</small></span>)}</div><div id="dday-timeline-rows" role="tabpanel" aria-label={tr("타임라인 항목")}>
 {tasks.map(task=>{const days=dayDifference(task.deadlineDate!,today),end=scale.position(days),label=days===0?'D-Day':days>0?`D-${days}`:`D+${-days}`;return <div key={task.id} className={`timeline-entry ${days<0?'past':''} ${task.completedAt?'is-complete':''}`} style={{'--timeline-group-color':color(task.categoryId)} as CSSProperties} title={`${task.title}\n${task.deadlineDate}`}>
  {renderTask(task)}<div className="timeline-chart"><div className="timeline-track" role="img" aria-label={`${task.title}: ${task.deadlineDate}, ${days===0?tr("오늘 D-Day"):days>0?tr("{0}일 남음", days):tr("{0}일 지남", -days)}`}><i className="timeline-origin" style={{left:`${scale.zero}%`}}/><div className="timeline-span" style={{left:`${Math.min(scale.zero,end)}%`,width:`${Math.abs(end-scale.zero)}%`}}/><span className="timeline-end" style={{left:`${end}%`}}><b/></span></div><div className="timeline-values"><strong>{label}</strong><time dateTime={task.deadlineDate!}>{task.deadlineDate}</time></div></div>
 </div>;})}
 </div></section>;
}
