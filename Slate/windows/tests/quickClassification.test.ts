import test from 'node:test';
import assert from 'node:assert/strict';
import {QuickClassificationSession,isQuickClassificationKey} from '../src/quickClassificationSession';
import {setTaskPriority,taskPriorityValue} from '../src/eisenhowerModel';
import {parseTaskNotes,formatTaskNotes} from '../src/subtasks';
import type {Snapshot,Task,Change} from '../src/types';
const stamp='2026-10-19T00:00:00Z',category={id:'work',name:'Synthetic area',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null};
const task=(id:string):Task=>({...category,id,categoryId:category.id,sectionId:null,title:'Synthetic '+id,notes:'Memo',completedAt:null,scheduledDate:'2026-10-25',scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:'2026-10-30',ddayEnabled:true});
const fixture=():Snapshot=>({categories:[category],sections:[],tasks:['a','b','c'].map(task)});
const apply=(data:Snapshot,changes:Change[])=>({...data,tasks:data.tasks.map(task=>(changes.find(change=>change.entity==='tasks'&&change.value.id===task.id)?.value as Task)??task)});

test('Q01 frozen IDs and skipping every task ends a finite session without classifying skipped work',()=>{
 const ids=['a','b','c'],session=new QuickClassificationSession(ids);ids.push('new');while(session.currentId)assert(session.skip());assert.equal(session.currentId,null);assert.deepEqual(session.ids,['a','b','c']);assert.deepEqual(session.counts,{pending:0,classified:0,skipped:3,excluded:0});assert.deepEqual(session.skippedIds,['a','b','c']);
});
test('Q04 failed classification stays on the same task and can retry; concurrent input is not queued',async()=>{
 let data=fixture(),release!:()=>void;const session=new QuickClassificationSession(['a','b']);let calls=0;
 const saving=session.classify(1,async plan=>{calls++;const changes=plan(data);await new Promise<void>(resolve=>{release=resolve;});throw new Error('Synthetic save failure');});assert.equal(session.busy,true);assert.equal(await session.classify(4,async()=>{calls++;}),false);assert.equal(session.skip(),false);assert.equal(await session.undo(async()=>{calls++;}),false);assert.equal(calls,1);release();await assert.rejects(saving);assert.equal(session.currentId,'a');assert.equal(session.counts.classified,0);assert.equal(session.canUndo,false);
 await session.classify(2,async plan=>{data=apply(data,plan(data));});assert.equal(session.currentId,'b');assert.equal(session.counts.classified,1);assert.deepEqual(taskPriorityValue(data.tasks[0]),{important:true,urgent:false});
});
test('Q05 classify and skip undo restore exact session order and only priority fields of the current task',async()=>{
 let data=fixture();const session=new QuickClassificationSession(['a','b','c']),mutate=async(plan:(current:Snapshot)=>Change[])=>{data=apply(data,plan(data));};
 await session.classify(4,mutate);session.skip();assert.equal(session.currentId,'c');await session.undo(mutate);assert.equal(session.currentId,'b');assert.deepEqual(session.counts,{pending:2,classified:1,skipped:0,excluded:0});
 data={...data,tasks:data.tasks.map(task=>task.id==='a'?{...task,title:'Externally changed title',scheduledDate:'2026-12-01',notes:formatTaskNotes({...parseTaskNotes(task.notes),memo:'External memo',tags:['External'],subtasks:[{id:'new',title:'Externally added step',completed:false}]})}:task)};
 await session.undo(mutate);const current=data.tasks[0];assert.equal(session.currentId,'a');assert.equal(current.title,'Externally changed title');assert.equal(current.scheduledDate,'2026-12-01');assert.deepEqual(parseTaskNotes(current.notes),{memo:'External memo',tags:['External'],subtasks:[{id:'new',title:'Externally added step',completed:false}],priority:{important:null,urgent:null}});assert.equal(session.canUndo,false);
});
test('undo rejects an external priority change without overwriting it or advancing the session',async()=>{
 let data=fixture();const session=new QuickClassificationSession(['a','b']),mutate=async(plan:(current:Snapshot)=>Change[])=>{data=apply(data,plan(data));};await session.classify(1,mutate);data=apply(data,setTaskPriority(data,'a',{important:false,urgent:false}));const before=structuredClone(data);await assert.rejects(session.undo(mutate),/PRIORITY_CONFLICT/);assert.deepEqual(data,before);assert.equal(session.currentId,'b');assert.equal(session.canUndo,true);assert.equal(session.counts.classified,1);
});
test('native operation Undo callback is awaited and skip Undo remains session-only',async()=>{
 let data=fixture();const session=new QuickClassificationSession(['a','b']),mutate=async(plan:(current:Snapshot)=>Change[])=>{data=apply(data,plan(data));};await session.classify(2,mutate);session.skip();let undoCalls=0,mutateCalls=0;const noMutation=async()=>{mutateCalls++;};
 await session.undo(noMutation,async()=>{undoCalls++;});assert.equal(undoCalls,0);assert.equal(mutateCalls,0);assert.equal(session.currentId,'b');
 await assert.rejects(session.undo(noMutation,async action=>{undoCalls++;assert.deepEqual(action,{kind:'classify',id:'a',before:{important:null,urgent:null},after:{important:true,urgent:false}});throw new Error('Synthetic operation conflict');}));assert.equal(session.currentId,'b');assert.equal(session.counts.classified,1);
 await session.undo(noMutation,async action=>{undoCalls++;data=apply(data,setTaskPriority(data,action.id,action.before,{expected:action.after,strict:true}));});assert.equal(session.currentId,'a');assert.equal(session.counts.classified,0);assert.equal(mutateCalls,0);assert.equal(undoCalls,2);
});
test('externally completed, deleted or classified pending tasks are excluded; created tasks are not inserted',()=>{
 const data=fixture(),session=new QuickClassificationSession(['a','b','c']);data.tasks[0].completedAt=stamp;data.tasks[1].deletedAt=stamp;data.tasks[2].notes=formatTaskNotes({memo:'',subtasks:[],priority:{important:false,urgent:false}});data.tasks.push(task('new'));assert(session.reconcile(data));assert.equal(session.currentId,null);assert.deepEqual(session.counts,{pending:0,classified:0,skipped:0,excluded:3});assert.deepEqual(session.state.map(entry=>entry.reason),['unavailable','unavailable','classified']);
});
test('classification revalidates the fixed task ID in the current mutation snapshot',async()=>{
 const data=fixture(),session=new QuickClassificationSession(['a','b']);data.tasks[0].completedAt=stamp;await assert.rejects(session.classify(1,async plan=>{plan(data);}),/TASK_UNAVAILABLE/);assert.equal(session.currentId,'a');assert.equal(taskPriorityValue(data.tasks[1]).important,null);
});
test('Q02/Q03 shortcut guards reject held keys, composition, editor targets, modifiers and disabled numeric keys',()=>{
 const event={key:'1',repeat:false,isComposing:false,keyCode:49,altKey:false,ctrlKey:false,metaKey:false,shiftKey:false};assert.equal(isQuickClassificationKey(event,null),1);
 for(const patch of [{repeat:true},{isComposing:true},{keyCode:229},{altKey:true},{ctrlKey:true},{metaKey:true},{shiftKey:true}])assert.equal(isQuickClassificationKey({...event,...patch},null),null);
 const editor={closest:()=>({})} as unknown as HTMLElement;assert.equal(isQuickClassificationKey(event,editor),null);assert.equal(isQuickClassificationKey(event,null,false),null);assert.equal(isQuickClassificationKey({...event,key:'ArrowRight'},null,false),'skip');assert.equal(isQuickClassificationKey({...event,key:'z',ctrlKey:true},null),'undo');assert.equal(isQuickClassificationKey({...event,key:'z',metaKey:true},null),'undo');
});
