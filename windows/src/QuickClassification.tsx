import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {t as tr} from './i18n';
import {PRIORITY_TAGS} from './priorityTags';
import {PriorityChangeError,matrixTasks,taskPriority} from './eisenhowerModel';
import {QuickClassificationSession,isQuickClassificationKey,type PriorityMutate,type PriorityUndo} from './quickClassificationSession';
import type {Snapshot,Task} from './types';
import {parseTaskNotes} from './subtasks';
import {DeadlineBadge} from './DeadlineBadge';
import {dateKey} from './domain';

export function QuickClassification({ids,data,mutate,onClose,onOpenTask,onUndoPriority}:{ids:readonly string[];data:Snapshot;mutate:PriorityMutate;onClose:()=>void;onOpenTask:(id:string)=>void;onUndoPriority?:PriorityUndo}) {
 const [session,setSession]=useState(()=>new QuickClassificationSession(ids)),[revision,update]=useState(0),[error,setError]=useState(''),[shortcuts,setShortcuts]=useState(true);
 const panel=useRef<HTMLDivElement>(null),opener=useRef<HTMLElement|null>(null),restoreFocus=useRef(true),dismiss=useRef(onClose);dismiss.current=onClose;
 const refresh=()=>update(value=>value+1),counts=session.counts,id=session.currentId,task=data.tasks.find(task=>task.id===id),notes=task?parseTaskNotes(task.notes):null;
 useEffect(()=>{if(session.reconcile(data))refresh();},[data,session,revision]);
 useEffect(()=>{
  opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const background=document.querySelector<HTMLElement>('.app-shell'),wasInert=background?.inert??false;if(background)background.inert=true;
  panel.current?.focus({preventScroll:true});
  return()=>{if(background)background.inert=wasInert;if(restoreFocus.current&&opener.current?.isConnected)opener.current.focus({preventScroll:true});};
 },[]);
 async function act(action:()=>Promise<unknown>|unknown){if(session.busy)return;const ownedFocus=!!panel.current?.contains(document.activeElement);if(ownedFocus&&document.activeElement instanceof HTMLButtonElement)panel.current?.focus({preventScroll:true});setError('');try{const result=action();refresh();await result;}catch(error){setError(tr(/처리 결과|UNKNOWN_RESPONSE|응답이 지연|timed?\s*out/i.test(String(error))?'저장 결과를 확인해야 합니다. 이 창을 닫고 다시 확인을 누른 뒤 계속해 주세요.':error instanceof PriorityChangeError&&error.code==='PRIORITY_CONFLICT'?'다른 곳에서 우선순위가 변경되었습니다. 최신 내용을 확인한 뒤 다시 분류해 주세요.':error instanceof PriorityChangeError&&error.code==='TASK_UNAVAILABLE'?'이 할 일은 완료되었거나 사용할 수 없습니다.':'분류를 저장하지 못했습니다. 현재 항목에서 다시 시도해 주세요.'));}finally{refresh();requestAnimationFrame(()=>{const active=document.activeElement;if(ownedFocus&&panel.current&&(!panel.current.contains(active)||(active instanceof HTMLButtonElement&&active.disabled)))panel.current.focus({preventScroll:true});});}}
 function key(event:KeyboardEvent<HTMLDivElement>){
  event.stopPropagation();if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;
  if(event.repeat&&(event.key==='Enter'||event.key===' ')){event.preventDefault();return;}
  if(event.key==='Escape'){event.preventDefault();if(!session.busy)dismiss.current();return;}
  if(event.key==='Tab'){
   const controls=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),summary,a[href]')].filter(node=>node.getClientRects().length),first=controls[0],last=controls.at(-1);
   if(!first){event.preventDefault();panel.current?.focus();}else if(event.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){event.preventDefault();last?.focus();}else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===panel.current)){event.preventDefault();first.focus();}return;
  }
  const command=isQuickClassificationKey(event.nativeEvent,event.target as HTMLElement,shortcuts);
  if(command!==null){event.preventDefault();if(session.busy)return;if(command==='undo')void act(()=>session.undo(mutate,onUndoPriority));else if(command==='skip')void act(()=>session.skip());else void act(()=>session.classify(command,mutate));}
 }
 const path=(task:Task)=>[data.categories.find(area=>area.id===task.categoryId)?.name,data.sections.find(list=>list.id===task.sectionId)?.name].filter(Boolean).join(' › ');
 return createPortal(<div className="quick-classification-overlay" onMouseDown={event=>{if(event.button===0&&event.target===event.currentTarget&&!session.busy)onClose();}}><div ref={panel} className="quick-classification" role="dialog" aria-modal="true" aria-label={tr('빠른 분류')} aria-busy={session.busy} tabIndex={-1} onKeyDown={key}>
  <header><h2>{tr('빠른 분류')}</h2><button type="button" aria-label={tr('빠른 분류 닫기')} disabled={session.busy} onClick={onClose}>×</button></header>
  <p className="quick-progress" role="status" aria-live="polite">{tr('{0} / {1}개 분류',counts.classified,session.ids.length)}{counts.skipped>0&&` · ${tr('{0}개 건너뜀',counts.skipped)}`}{counts.excluded>0&&` · ${tr('{0}개 제외',counts.excluded)}`}</p>
  {counts.excluded>0&&<p className="quick-excluded">{tr('완료·삭제되었거나 이미 분류된 항목은 이번 회차에서 제외했습니다.')}</p>}
  {task&&id?<div className="quick-current" data-quick-task={id}>
   <h3 aria-live="polite">{task.title}</h3><div className="quick-task-meta"><span>{path(task)}</span>{task.deadlineDate&&<DeadlineBadge date={task.deadlineDate} today={dateKey()}/>}</div>
   <div className="quick-choices">{PRIORITY_TAGS.map((quadrant,index)=><button type="button" key={quadrant.id} aria-keyshortcuts={shortcuts?String(index+1):undefined} disabled={session.busy} onClick={()=>void act(()=>session.classify((index+1) as 1|2|3|4,mutate))}>{shortcuts&&<kbd aria-hidden="true">{index+1}</kbd>}{tr(quadrant.title)}</button>)}</div>
   <details className="quick-details"><summary>{tr('상세 보기')}</summary>{notes?.memo&&<p>{notes.memo}</p>}{notes&&notes.subtasks.length>0&&<p>{tr('하위 할 일 {0}/{1} 완료',notes.subtasks.filter(item=>item.completed).length,notes.subtasks.length)}</p>}<button type="button" disabled={session.busy} onClick={()=>{restoreFocus.current=false;onClose();onOpenTask(task.id);}}>{tr('할 일 편집')}</button></details>
  </div>:<div className="quick-finished" role="status"><h3>{tr('이번 회차를 마쳤습니다.')}</h3>{counts.skipped>0&&<button type="button" disabled={session.busy} onClick={()=>{const available=new Set(matrixTasks(data).filter(task=>taskPriority(task)===null).map(task=>task.id));setSession(new QuickClassificationSession(session.skippedIds.filter(id=>available.has(id))));setError('');panel.current?.focus();}}>{tr('건너뛴 항목 다시 분류')}</button>}</div>}
  {error&&<p className="matrix-error" role="alert">{error}</p>}
  <label className="quick-shortcuts"><input type="checkbox" checked={shortcuts} onChange={event=>setShortcuts(event.target.checked)}/>{tr('숫자 단축키 사용')}</label>
  <footer><button type="button" disabled={session.busy||!session.canUndo} onClick={()=>void act(()=>session.undo(mutate,onUndoPriority))}>{tr('실행 취소')}</button><span/>{id&&<button type="button" disabled={session.busy} onClick={()=>void act(()=>session.skip())}>{tr('건너뛰기')}</button>}<button type="button" disabled={session.busy} onClick={onClose}>{tr('닫기')}</button></footer>
 </div></div>,document.body);
}
