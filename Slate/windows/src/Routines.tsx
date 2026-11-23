import {useState} from 'react';
import {addDays,dateKey} from './domain';
import {t as tr,weekdayLabels} from './i18n';
import {readRoutine,routineDue,routineRows,saveRoutine,stepDone,toggleRoutineStep} from './routines';
import type {Change,Snapshot,Task} from './types';
import './routines.css';

export function Routines({data,mutate}:{data:Snapshot;mutate:(fn:(data:Snapshot)=>Change[])=>Promise<void>}){
 const days=weekdayLabels();
 const [date,setDate]=useState(dateKey()),[mode,setMode]=useState<'due'|'all'|'archived'>('due');
 const [editor,setEditor]=useState<{id:string|null;title:string;frequency:'daily'|'weekly';weekdays:number[];steps:string}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const rows=routineRows(data).filter(t=>mode==='archived'?!!t.deletedAt:!t.deletedAt&&(mode==='all'||routineDue(readRoutine(t)!,date)));

 const action=async(fn:()=>Promise<void>)=>{
  setBusy(true);setError('');
  try{await fn();}
  catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{setBusy(false);}
 };
 const edit=(task:Task)=>{
  const routine=readRoutine(task)!;
  setEditor({id:task.id,title:task.title,frequency:routine.frequency,weekdays:routine.weekdays,steps:routine.steps.map(step=>step.title).join('\n')});
 };
 const archive=(task:Task)=>void action(()=>mutate(current=>{
  const latest=current.tasks.find(t=>t.id===task.id);
  if(!latest)return [];
  const now=new Date().toISOString();
  return [{entity:'tasks',value:{...latest,deletedAt:latest.deletedAt?null:now,updatedAt:now}}];
 }));
 const filters=[['due','이 날짜의 루틴'],['all','모든 루틴'],['archived','보관함']] as const;

 return <section className="routines" aria-label={tr('루틴 관리')}>
  <div className="routine-toolbar">
   <div className="routine-date-controls">
    <div className="routine-date-nav">
     <button type="button" aria-label={tr('루틴 이전 날짜')} onClick={()=>setDate(addDays(date,-1))}>‹</button>
     <input type="date" aria-label={tr('루틴 날짜')} value={date} onChange={event=>{if(event.target.value)setDate(event.target.value);}}/>
     <button type="button" aria-label={tr('루틴 다음 날짜')} onClick={()=>setDate(addDays(date,1))}>›</button>
    </div>
    <button type="button" className="text-button" onClick={()=>setDate(dateKey())}>{tr('오늘')}</button>
   </div>
   <button type="button" className="primary" onClick={()=>setEditor({id:null,title:'',frequency:'daily',weekdays:[1],steps:''})}>{tr('+ 새 루틴')}</button>
  </div>
  <div className="routine-tabs" role="group" aria-label={tr('루틴 표시 범위')}>
   {filters.map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{tr(label)}</button>)}
  </div>
  {error&&!editor&&<p className="inline-error" role="alert">{tr(error)}</p>}
  {!rows.length&&<div className="empty-state">
   <p>{tr(mode==='archived'?'보관한 루틴이 없어요':mode==='all'?'저장된 루틴이 없습니다.':'이 날짜에 예정된 루틴이 없습니다.')}</p>
  </div>}
  <div className="routine-cards">
   {rows.map(task=>{
    const routine=readRoutine(task)!;
    const due=routineDue(routine,date);
    const steps=routine.steps.map(step=>({...step,done:stepDone(data,task.id,step.id,date)}));
    const count=steps.filter(step=>step.done).length;
    const complete=steps.length>0&&count===steps.length;

    return <article className="routine-card" key={task.id} aria-label={tr('{0} 루틴',task.title)} data-complete={complete||undefined}>
     <header className="routine-card-heading">
      <div>
       <h2>{task.title}</h2>
       <p>{routine.frequency==='daily'?tr('매일'):tr('매주 {0}',routine.weekdays.map(day=>days[day]).join(' · '))}</p>
      </div>
      <span className="routine-count">{tr('{0}/{1}단계 완료',count,steps.length)}</span>
     </header>
     <progress className="routine-progress" aria-label={tr('{0} 진행률',task.title)} max={Math.max(1,steps.length)} value={count}/>
     {!due&&!task.deletedAt&&<p className="routine-note">{tr('선택한 날짜에는 반복하지 않는 루틴입니다.')}</p>}
     <ol className="routine-steps" role="list">
      {steps.map(step=><li key={step.id}>
       <label className="routine-step">
        <input type="checkbox" aria-label={`${task.title}: ${step.title}`} checked={step.done} disabled={busy||!due||!!task.deletedAt} onChange={()=>void action(()=>mutate(current=>toggleRoutineStep(current,task.id,step.id,date)))}/>
        <span className="routine-check" aria-hidden="true"/>
        <span className="routine-step-title">{step.title}</span>
       </label>
      </li>)}
     </ol>
     <footer className="routine-card-actions">
      {!task.deletedAt&&<button type="button" className="text-button" disabled={busy} onClick={()=>edit(task)}>{tr('루틴 수정')}</button>}
      <button type="button" className="text-button" disabled={busy} onClick={()=>archive(task)}>{task.deletedAt?tr('루틴 복원'):tr('보관하기')}</button>
     </footer>
    </article>;
   })}
  </div>
  {editor&&<div className="overlay">
   <form className="dialog routine-editor" role="dialog" aria-label={tr('루틴 편집')} onSubmit={e=>{
    e.preventDefault();
    void action(async()=>{await mutate(current=>saveRoutine(current,editor.id,editor.title,editor.frequency,editor.weekdays,editor.steps));setEditor(null);});
   }}>
    <div className="dialog-heading">
     <h2>{editor.id?tr('루틴 수정'):tr('새 루틴')}</h2>
     <button type="button" className="icon-button" aria-label={tr('루틴 편집 닫기')} disabled={busy} onClick={()=>setEditor(null)}>×</button>
    </div>
    <label>{tr('루틴 이름')}<input autoFocus aria-label={tr('루틴 이름')} maxLength={200} value={editor.title} onChange={e=>setEditor({...editor,title:e.target.value})} placeholder={tr('예: 운동')}/></label>
    <label>{tr('반복')}<select aria-label={tr('루틴 반복')} value={editor.frequency} onChange={e=>setEditor({...editor,frequency:e.target.value as 'daily'|'weekly'})}>
     <option value="daily">{tr('매일')}</option><option value="weekly">{tr('매주 · 요일 선택')}</option>
    </select></label>
    {editor.frequency==='weekly'&&<div className="routine-weekdays">{days.map((day,n)=><label key={day}>
     <input type="checkbox" aria-label={tr('{0}요일 반복',day)} checked={editor.weekdays.includes(n)} onChange={e=>setEditor({...editor,weekdays:e.target.checked?[...editor.weekdays,n]:editor.weekdays.filter(v=>v!==n)})}/>{day}
    </label>)}</div>}
    <label>{tr('단계 · 한 줄에 하나씩')}<textarea aria-label={tr('루틴 단계')} rows={7} value={editor.steps} onChange={e=>setEditor({...editor,steps:e.target.value})} placeholder={tr('몸풀기\n달리기\n스트레칭')}/></label>
    <p className="hint">{tr('단계는 위에서 아래 순서대로 표시됩니다. 체크는 날짜별로 저장됩니다.')}</p>
    {error&&<p className="inline-error" role="alert">{tr(error)}</p>}
    <button className="primary full" disabled={busy}>{tr('루틴 저장')}</button>
   </form>
  </div>}
 </section>;
}
