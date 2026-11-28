import {useEffect,useRef,useState} from 'react';
import {bridge} from './bridge';
import {effectiveStudyCheck,isStudyRepeat,studyDetails} from './examPlan';
import {workspaceData} from './projectLifecycle';
import {regularData} from './routines';
import {timetableCandidates} from './timetable';
import {formatTaskNotes,parseTaskNotes,type StudyCheck} from './subtasks';
import type {Change,Snapshot} from './types';

type Cell = {task:string;chapter:string;book:string;step:string;check:StudyCheck};
type Repeat = {task:string;day:string|null;title:string;material:string;check:StudyCheck};
export type StudyExchange = {cells:Cell[];repeats:Repeat[];removed:string[]};
type ExchangeResult = {cells:Cell[];repeats:Repeat[];missing:boolean};

export function studyExchange(snapshot:Snapshot):StudyExchange {
  const detail=studyDetails(snapshot);
  const visible=workspaceData(regularData(snapshot));
  const cells:Cell[]=[];
  const repeats:Repeat[]=[];
  for(const task of timetableCandidates(visible)){
    const link=detail.get(task.id);
    if(!link)continue;
    const notes=parseTaskNotes(task.notes);
    if(link.stage)for(const item of notes.subtasks){
      if(!item.studyCheck)continue;
      cells.push({task:task.id,chapter:item.id,...link.stage,
        check:effectiveStudyCheck(item.studyCheck,item.completed,task.updatedAt)});
    }
    if(isStudyRepeat(task.id))repeats.push({task:task.id,day:task.scheduledDate,title:task.title,material:link.material??'',
      check:effectiveStudyCheck(notes.studyCheck,!!task.completedAt,task.updatedAt)});
  }
  const available=new Set(repeats.map(row=>row.task));
  const removed=snapshot.tasks.filter(task=>isStudyRepeat(task.id)&&!available.has(task.id)).map(task=>task.id);
  return {cells,repeats,removed};
}

export function applyStudyExchange(snapshot:Snapshot,sent:StudyExchange,result:ExchangeResult):Change[] {
  const latest=studyExchange(snapshot);
  const key=(cell:Cell)=>cell.task+'/'+cell.chapter;
  const sentCells=new Map(sent.cells.map(cell=>[key(cell),cell]));
  const sentRepeats=new Map(sent.repeats.map(row=>[row.task,row]));
  const liveCells=new Map(latest.cells.map(cell=>[key(cell),cell]));
  const liveRepeats=new Map(latest.repeats.map(row=>[row.task,row]));
  const changes=new Map<string,Change>();
  const rows=new Map(snapshot.tasks.map(row=>[row.id,row]));
  const equal=(a:StudyCheck|undefined,b:StudyCheck|undefined)=>!!a&&!!b&&a.status===b.status&&a.at===b.at;
  for(const cell of result.cells){
    const id=key(cell);
    const live=liveCells.get(id);
    if(!live||live.book!==cell.book||live.step!==cell.step||!equal(live.check,sentCells.get(id)?.check)||equal(live.check,cell.check))continue;
    const task=(changes.get(cell.task)?.value??rows.get(cell.task)) as Snapshot['tasks'][number];
    const notes=parseTaskNotes(task.notes);
    notes.subtasks=notes.subtasks.map(item=>item.id===cell.chapter?{...item,studyCheck:cell.check,completed:cell.check.status!=='pending'}:item);
    const now=new Date().toISOString();
    const complete=notes.subtasks.every(item=>item.completed);
    changes.set(task.id,{entity:'tasks',value:{...task,notes:formatTaskNotes(notes),updatedAt:now,completedAt:complete?task.completedAt??now:null}});
  }
  for(const row of result.repeats){
    const live=liveRepeats.get(row.task);
    if(!live||!equal(live.check,sentRepeats.get(row.task)?.check)||equal(live.check,row.check))continue;
    const task=rows.get(row.task)!;
    const notes=parseTaskNotes(task.notes);
    changes.set(task.id,{entity:'tasks',value:{...task,notes:formatTaskNotes({...notes,studyCheck:row.check}),
      updatedAt:new Date().toISOString(),completedAt:row.check.status==='pending'?null:task.completedAt??row.check.at}});
  }
  return [...changes.values()];
}

export function useStudyExchange(enabled:boolean,snapshot:Snapshot,mutate:(changes:(current:Snapshot)=>Change[],recordHistory?:boolean)=>Promise<void>) {
  const current=useRef(snapshot);
  const lastSent=useRef('');
  const present=useRef(false);
  const wake=useRef<()=>void>(()=>{});
  const [issue,setIssue]=useState('');
  current.current=snapshot;
  useEffect(()=>{
    if(!enabled)return;
    let running=false,cancelled=false,again=false,forced=false;
    let timer:ReturnType<typeof setTimeout>|undefined;
    async function exchange(){
      if(running||cancelled)return;
      const prepared=studyExchange(current.current);
      const signature=JSON.stringify(prepared);
      if(!prepared.cells.length&&!prepared.repeats.length&&!prepared.removed.length)return;
      if(!forced&&lastSent.current===signature)return;
      forced=false;running=true;
      try{
        const result=await bridge<ExchangeResult>('study.exchange',prepared);
        if(cancelled)return;
        present.current=true;
        if(result.cells.length||result.repeats.length)await mutate(data=>applyStudyExchange(data,prepared,result),false);
        lastSent.current=signature;
        setIssue(result.missing?'Daily Study에서 보관되거나 제거된 교재 단계가 있습니다.':'');
      }catch{
        present.current=false;
        if(!cancelled)setIssue('Daily Study 연결을 기다리는 중입니다. 변경은 Slate에 저장되어 있습니다.');
      }finally{
        running=false;
        if(again){again=false;schedule();}
      }
    }
    function schedule(force=false){
      forced=forced||force;
      if(running){again=true;return;}
      clearTimeout(timer);
      timer=setTimeout(()=>void exchange(),150);
    }
    wake.current=schedule;
    const refresh=()=>schedule(true);
    const retry=setInterval(()=>{if(!present.current)schedule(true);},30_000);
    window.addEventListener('slate-daily-study-changed',refresh);
    window.addEventListener('focus',refresh);
    schedule(true);
    return()=>{
      cancelled=true;
      clearInterval(retry);clearTimeout(timer);
      window.removeEventListener('slate-daily-study-changed',refresh);
      window.removeEventListener('focus',refresh);
      wake.current=()=>{};
    };
  },[enabled,mutate]);
  useEffect(()=>wake.current(),[snapshot]);
  return issue;
}
