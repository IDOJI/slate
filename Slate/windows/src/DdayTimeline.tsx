import {t as tr,localeTag} from './i18n';
import type {ReactNode} from 'react';
import {dayDifference} from './domain';
import {timelineScale} from './ddayTimeline';
import type {Task} from './types';
import './ddayTimeline.css';
export function DdayTimeline({tasks,today,renderTask}:{tasks:Task[];today:string;renderTask:(task:Task)=>ReactNode}){
 const scale=timelineScale(tasks,today);
 return <section className="dday-timeline" aria-label={tr("D-Day 타임라인")}><p className="hint">{tr("오늘부터 목표일까지의 거리입니다. 모든 항목은 같은 날짜 눈금을 사용합니다.")}</p><div className="dday-axis"><span className="timeline-today" style={{left:`${scale.zero}%`}}>{tr("오늘 · ")}{today.slice(5)}</span>{scale.ticks.map(t=><span className="timeline-tick" key={t.days} style={{left:`${t.position}%`}}>{t.date.slice(5)}<small>{t.days===0?tr("오늘"):t.days>0?tr("+{0}일", t.days):tr("{0}일", t.days)}</small></span>)}</div>
 {tasks.map(task=>{const days=dayDifference(task.deadlineDate!,today),end=scale.position(days);return <div key={task.id} className={`timeline-entry ${days<0?'past':''} ${task.completedAt?'is-complete':''}`}>{renderTask(task)}<div className="timeline-track" role="img" aria-label={`${task.title}: ${task.deadlineDate}, ${days===0?tr("오늘 D-Day"):days>0?tr("{0}일 남음", days):tr("{0}일 지남", -days)}`}><i className="timeline-origin" style={{left:`${scale.zero}%`}}/><div className="timeline-span" style={{left:`${Math.min(scale.zero,end)}%`,width:`${Math.abs(end-scale.zero)}%`}}/><span className="timeline-end" style={{left:`${end}%`}}><b/>{days===0?'D-Day':days>0?`D-${days}`:`D+${-days}`}</span></div></div>;})}
 </section>;
}
