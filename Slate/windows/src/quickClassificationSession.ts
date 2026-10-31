import {matrixTasks,PriorityChangeError,setTaskPriority,taskPriority,taskPriorityValue} from './eisenhowerModel';
import {priorityFor,type PriorityValue,type QuadrantNumber} from './priorityValue';
import type {Change,Snapshot} from './types';

export type QuickStatus='pending'|'classified'|'skipped'|'excluded';
export interface QuickEntry {id:string;status:QuickStatus;reason?:'unavailable'|'classified'}
export type QuickAction={kind:'classify';id:string;before:PriorityValue;after:PriorityValue}|{kind:'skip';id:string};
export type PriorityMutate=(plan:(current:Snapshot)=>Change[])=>Promise<void>;
export type PriorityUndo=(action:Extract<QuickAction,{kind:'classify'}>)=>Promise<void>;

// Session membership is fixed. Skip does not append the task to a queue again.
export class QuickClassificationSession {
 readonly ids:readonly string[];
 private entries:QuickEntry[];
 private history:QuickAction[]=[];
 busy=false;
 constructor(ids:readonly string[]){this.ids=Object.freeze([...new Set(ids)]);this.entries=this.ids.map(id=>({id,status:'pending'}));}
 get currentId(){return this.entries.find(entry=>entry.status==='pending')?.id??null;}
 get state(){return this.entries.map(entry=>({...entry}));}
 get counts(){return this.entries.reduce((counts,entry)=>({...counts,[entry.status]:counts[entry.status]+1}),{pending:0,classified:0,skipped:0,excluded:0});}
 get canUndo(){return this.history.length>0;}
 get lastAction(){return this.history.at(-1);}
 get skippedIds(){return this.entries.filter(entry=>entry.status==='skipped').map(entry=>entry.id);}
 reconcile(data:Snapshot){
  if(this.busy)return false;
  const active=new Map(matrixTasks(data).map(task=>[task.id,task]));let changed=false;
  this.entries=this.entries.map(entry=>{
   if(entry.status!=='pending')return entry;
   const task=active.get(entry.id),reason=!task?'unavailable':taskPriority(task)!==null?'classified':null;
   if(!reason)return entry;changed=true;return {...entry,status:'excluded',reason};
  });return changed;
 }
 private mark(id:string,status:QuickStatus){this.entries=this.entries.map(entry=>entry.id===id?{id,status}:entry);}
 async classify(quadrant:QuadrantNumber,mutate:PriorityMutate){
  if(this.busy||!this.currentId)return false;
  const id=this.currentId,after=priorityFor(quadrant);let before:PriorityValue|undefined;
  this.busy=true;
  try{
   await mutate(current=>{const task=matrixTasks(current).find(task=>task.id===id);if(!task)throw new PriorityChangeError('TASK_UNAVAILABLE');if(taskPriority(task)!==null)throw new PriorityChangeError('PRIORITY_CONFLICT');before=taskPriorityValue(task);return setTaskPriority(current,id,after,{expected:before,strict:true});});
   if(!before)throw new PriorityChangeError('TASK_UNAVAILABLE');
   this.mark(id,'classified');this.history.push({kind:'classify',id,before,after});return true;
  }finally{this.busy=false;}
 }
 skip(){if(this.busy||!this.currentId)return false;const id=this.currentId;this.mark(id,'skipped');this.history.push({kind:'skip',id});return true;}
 async undo(mutate:PriorityMutate,undoPriority?:PriorityUndo){
  const action=this.lastAction;if(this.busy||!action)return false;
  this.busy=true;
  try{
   if(action.kind==='classify'){if(undoPriority)await undoPriority({...action,before:{...action.before},after:{...action.after}});else await mutate(current=>setTaskPriority(current,action.id,action.before,{expected:action.after,strict:true}));}
   this.history.pop();this.mark(action.id,'pending');return true;
  }finally{this.busy=false;}
 }
}

export function isQuickClassificationKey(event:Pick<KeyboardEvent,'key'|'repeat'|'isComposing'|'keyCode'|'altKey'|'ctrlKey'|'metaKey'|'shiftKey'>,target:HTMLElement|null,shortcuts=true):'skip'|'undo'|QuadrantNumber|null {
 if(event.repeat||event.isComposing||event.keyCode===229||event.altKey||target?.closest('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"]'))return null;
 if((event.ctrlKey||event.metaKey)&&!event.shiftKey&&event.key.toLowerCase()==='z')return 'undo';
 if(event.ctrlKey||event.metaKey||event.shiftKey)return null;
 if(event.key==='ArrowRight')return 'skip';
 if(shortcuts&&/^[1-4]$/.test(event.key))return Number(event.key) as QuadrantNumber;
 return null;
}
