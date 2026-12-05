import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {dayPlanDuration, nextPlanningMinute, remainingDayPlan, scheduledToday, type DayPlan, type DayPlanEvent, type DayPlanRequest} from './dayPlan';
import {formatCalendarDate} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import {localeTag, t as tr} from './i18n';
import {minuteLabel, validTimeRange} from './timetable';
import type {Task} from './types';
import {V2Dialog} from './V2Dialog';
import './day-plan.css';

export type ApplyDayPlan = (request:DayPlanRequest, preview:DayPlan)=>Promise<void>;
type Props = {
  day:string; scopeLabel:string; tasks:Task[]; candidates:Task[]; events:DayPlanEvent[];
  calendarReady:boolean; calendarError:boolean; onApply:ApplyDayPlan; onClose:()=>void;
};

function parseTime(value:string, end=false):number {
  if(!value) return NaN;
  if(end&&value==='00:00') return 1440;
  const [hour,minute]=value.split(':').map(Number);
  return hour*60+minute;
}

export function DayPlanDialog({day,scopeLabel,tasks,candidates,events,calendarReady,calendarError,onApply,onClose}:Props) {
  const [now,setNow]=useState(nextPlanningMinute);
  const [start,setStart]=useState(()=>minuteLabel(Math.min(1439,Math.ceil(now/5)*5)));
  const [end,setEnd]=useState(()=>now<23*60?'23:00':'00:00');
  const [skipped,setSkipped]=useState<Set<string>>(new Set());
  const [estimates,setEstimates]=useState<Record<string,string>>({});
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const inFlight=useRef(false);
  const display=useCalendarDateDisplay();
  const dateLabel=(value:string)=>formatCalendarDate(value,display.format,localeTag());
  const selected=candidates.filter(task=>!skipped.has(task.id));
  const request:DayPlanRequest={
    day,start:parseTime(start),end:parseTime(end,true),
    durations:Object.fromEntries(selected.map(task=>[task.id,Number(estimates[task.id]??dayPlanDuration(task))])),
  };
  const validEstimates=Object.values(request.durations).every(minutes=>Number.isInteger(minutes)&&minutes>=1&&minutes<=1440);
  const validWindow=validTimeRange(Math.max(now,request.start),request.end);
  const plan=validEstimates&&validWindow?remainingDayPlan(tasks,candidates,events,request,now):null;
  const results=new Map(plan?.placements.map(row=>[row.id,row.time]));
  const first=plan?.placements.flatMap(row=>row.time?[{id:row.id,start:row.time.start}]:[])
    .sort((a,b)=>a.start-b.start)[0];
  const firstTask=first&&candidates.find(task=>task.id===first.id);
  const unplaced=plan?.placements.filter(row=>!row.time).length??0;

  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(nextPlanningMinute()),5000);
    return()=>window.clearInterval(timer);
  },[]);

  async function apply() {
    if(!plan?.placements.length||!calendarReady||inFlight.current)return;
    inFlight.current=true;
    setError('');setSaving(true);
    try {await onApply(request,plan);onClose();}
    catch(cause){setNow(nextPlanningMinute());setError(cause instanceof Error?cause.message:String(cause));}
    finally{inFlight.current=false;setSaving(false);}
  }

  return createPortal(<V2Dialog title={tr('오늘 일정 짜기')} className="day-plan-dialog" busy={saving} onClose={onClose}>
    <fieldset className="day-plan-controls" disabled={saving}>
      <label>{tr('배치 시작')}<input type="time" value={start} onChange={event=>{setStart(event.target.value);setError('');}}/></label>
      <label>{tr('배치 종료')}<input type="time" value={end} onChange={event=>{setEnd(event.target.value);setError('');}}/></label>
      {end==='00:00'&&<span>{tr('자정까지')}</span>}
    </fieldset>
    {!calendarReady&&<p role="status">{tr('오늘 캘린더를 확인하는 중…')}</p>}
    {calendarReady&&calendarError&&<p className="day-plan-warning" role="status">{tr('연결된 캘린더 일부를 불러오지 못했습니다. 예정된 일정을 확인하세요.')}</p>}
    {!validWindow&&<p className="inline-error">{tr('현재 시각 이후로 배치할 시간 범위를 정하세요.')}</p>}
    {!validEstimates&&<p className="inline-error">{tr('소요 시간을 1~1440분으로 입력하세요.')}</p>}
    <div className="day-plan-summary">
      <div>{scopeLabel&&<span>{scopeLabel}</span>}<strong>{tr('빈 시간 {0}분',plan?.free??0)}</strong><span>{tr('선택한 분량 {0}분',plan?.required??0)}</span></div>
      {candidates.length>0&&<button type="button" className="text-button" disabled={saving} onClick={()=>{
        setSkipped(selected.length?new Set(candidates.map(task=>task.id)):new Set());setError('');
      }}>{selected.length?tr('모두 해제'):tr('모두 선택')}</button>}
    </div>
    {first&&firstTask&&<p className="day-plan-first">{minuteLabel(first.start)} <strong>{firstTask.title}</strong></p>}
    {candidates.length===0?<p className="day-plan-empty">{tr('오늘이나 이전 날짜에 할 미완료 항목이 없습니다.')}</p>:
    <ul className="day-plan-list" aria-label={tr('오늘과 밀린 할 일')}>
      {candidates.map(task=>{
        const enabled=!skipped.has(task.id), fixed=scheduledToday(task,day);
        const time=results.get(task.id);
        const when=task.deadlineDate ? tr('마감 {0}',dateLabel(task.deadlineDate)) : tr('마감일 없음');
        const origin=task.scheduledDate ? tr('예정 {0}',dateLabel(task.scheduledDate)) : '';
        return <li key={task.id} className="day-plan-row" data-day-plan-task={task.id}>
          <input type="checkbox" checked={enabled} aria-label={tr('{0} 배치 대상',task.title)} disabled={saving} onChange={()=>{
            setSkipped(current=>{const next=new Set(current);if(enabled)next.add(task.id);else next.delete(task.id);return next;});setError('');
          }}/>
          <div className="day-plan-item"><strong>{task.title}</strong><small className={task.deadlineDate&&task.deadlineDate<=day?'day-plan-due':''}>{[when,origin].filter(Boolean).join(' · ')}</small></div>
          <label className="day-plan-length">
            <input type="number" min={1} max={1440} value={estimates[task.id]??dayPlanDuration(task)} disabled={saving||!enabled}
              aria-label={tr('{0} 소요 시간(분)',task.title)} onChange={event=>{setEstimates(previous=>({...previous,[task.id]:event.target.value}));setError('');}}/>
            <span>{tr('분')}</span>
          </label>
          <span className="day-plan-result" data-overflow={enabled&&!time&&!!plan||undefined}>
            {!enabled?(fixed?tr('현재 시간 유지'):tr('제외됨')):time?minuteLabel(time.start)+'–'+minuteLabel(time.end):plan?(fixed?tr('시간 배치 해제'):tr('오늘 미배치')):'—'}
          </span>
        </li>;
      })}
    </ul>}
    {error&&<p className="inline-error" role="alert">{tr(error)}</p>}
    <div className="day-plan-footer">
      <span aria-live="polite">{plan&&tr('{0}개 배치 · {1}개 미배치',plan.placements.length-unplaced,plan.overflow.length)}</span>
      <button type="button" className="primary" disabled={saving||!calendarReady||!plan?.placements.length} onClick={()=>void apply()}>
        {saving?tr('저장 중…'):tr('시간표에 적용')}
      </button>
    </div>
  </V2Dialog>,document.body);
}
