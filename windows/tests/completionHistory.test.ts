import assert from 'node:assert/strict';
import test from 'node:test';
import {CompletionHistory,type CompletionEntry} from '../src/completionHistory';
import type {Category,Change,Snapshot,Task} from '../src/types';

const now='2026-09-11T00:00:00.000Z',later='2026-09-11T00:01:00.000Z';
const category=(id:string):Category=>({id,name:id,sortKey:'0000000000',createdAt:now,updatedAt:now,deletedAt:null});
const task=(id:string,patch:Partial<Task>={}):Task=>({id,title:id,notes:'',categoryId:'work',sectionId:'alpha',sortKey:'1'.padStart(30,'0'),scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:now,deletedAt:null,createdAt:now,updatedAt:now,...patch});
const snapshot=(tasks:Task[]=[]):Snapshot=>({categories:[category('inbox'),category('work')],sections:[{...category('alpha'),categoryId:'work'}],tasks});
function apply(data:Snapshot,changes:Change[]):Snapshot{
  const next=structuredClone(data);
  for(const change of changes){
    assert.equal(change.entity,'tasks');
    const index=next.tasks.findIndex(t=>t.id===change.value.id);
    assert.ok(index>=0);
    next.tasks[index]=change.value as Task;
  }
  return next;
}

test('D-Day removal undo preserves newer edits and shares completion LIFO order',()=>{
  const history=new CompletionHistory(),before=task('a',{completedAt:null,ddayEnabled:true,deadlineDate:'2026-10-30'}),after={...before,ddayEnabled:false};
  history.recordDday(before,after);history.record('b',now);
  let data=snapshot([{...after,title:'new title',notes:'new notes',deadlineDate:'2026-11-01'},task('b')]);
  let plan=history.planUndo(data)!;assert.equal(plan.entry.taskId,'b');data=apply(data,plan.changes);history.commitUndo(plan.entry);
  plan=history.planUndo(data)!;assert.ok(plan.entry.dday);const restored=plan.changes[0].value as Task;
  assert.equal(restored.ddayEnabled,true);assert.equal(restored.deadlineDate,'2026-11-01');assert.equal(restored.title,'new title');assert.equal(restored.notes,'new notes');
  assert.equal(history.size,1);assert.deepEqual(history.planUndo(data)!.entry,plan.entry); // Failed persistence does not consume undo.
  history.commitUndo(plan.entry);assert.equal(history.size,0);
});

test('undo D-Day registration removes only its automatically introduced date',()=>{
  const history=new CompletionHistory(),before=task('a',{completedAt:null}),after={...before,ddayEnabled:true,deadlineDate:'2026-10-09'};
  history.recordDday(before,after);const data=snapshot([after]);const plan=history.planUndo(data)!;
  assert.equal((plan.changes[0].value as Task).deadlineDate,null);assert.equal((plan.changes[0].value as Task).ddayEnabled,false);
  plan.entry.dday!.before.deadlineDate='2099-01-01';assert.equal(history.planUndo(data)!.entry.dday!.before.deadlineDate,null);
});

test('D-Day undo skips conflicting dates, flags, deleted tasks and parents',()=>{
  for(const alter of [(t:Task)=>{t.deadlineDate='2026-11-01';},(t:Task)=>{t.ddayEnabled=false;},(t:Task)=>{t.deletedAt=now;},(t:Task)=>{t.categoryId='missing';}]){
    const history=new CompletionHistory(),before=task('a',{completedAt:null}),after={...before,ddayEnabled:true,deadlineDate:'2026-10-09'};
    history.recordDday(before,after);const data=snapshot([after]);alter(data.tasks[0]);const original=structuredClone(data);
    assert.equal(history.planUndo(data),null);assert.deepEqual(data,original);
  }
  const history=new CompletionHistory(),before=task('a',{ddayEnabled:true,deadlineDate:'2026-10-30'}),after={...before,ddayEnabled:false};
  history.recordDday(before,after);assert.equal(history.planUndo(snapshot([{...after,deadlineDate:null}])),null);
});

test('rapid flag changes undo one at a time in reverse order',()=>{
  const history=new CompletionHistory(),off=task('a',{completedAt:null,deadlineDate:'2026-10-30'}),on={...off,ddayEnabled:true};
  history.recordDday(off,on);history.recordDday(on,off);let data=snapshot([off]);
  for(const expected of [true,false]){const plan=history.planUndo(data)!;data=apply(data,plan.changes);history.commitUndo(plan.entry);assert.equal(data.tasks[0].ddayEnabled,expected);}
  assert.equal(history.size,0);history.recordDday(off,off);assert.equal(history.size,0);
});

test('only locally recorded completions are undone in reverse successful completion order',()=>{
  const history=new CompletionHistory();
  let data=snapshot([task('a'),task('b',{completedAt:later}),task('remote')]);
  assert.equal(history.planUndo(data),null);
  history.record('a',now);history.record('b',later);
  assert.equal(history.size,2);
  const second=history.planUndo(data)!;
  assert.equal(second.entry.taskId,'b');
  assert.equal(history.size,2);
  data=apply(data,second.changes);history.commitUndo(second.entry);
  assert.equal(history.size,1);
  const first=history.planUndo(data)!;
  assert.equal(first.entry.taskId,'a');
  data=apply(data,first.changes);history.commitUndo(first.entry);
  assert.equal(history.planUndo(data),null);
  assert.equal(history.size,0);
  assert.equal(data.tasks.find(t=>t.id==='remote')!.completedAt,now);
});

test('undo preserves every latest task field except completion and update time',()=>{
  const history=new CompletionHistory();history.record('a',now);
  const latest=task('a',{title:'edited title',notes:'edited notes',categoryId:'inbox',sectionId:null,scheduledDate:'2026-09-15',deadlineDate:'2026-10-01',ddayEnabled:true,sortKey:'5'.padStart(30,'0'),updatedAt:later});
  const data=snapshot([latest]),before=structuredClone(data),plan=history.planUndo(data)!;
  assert.deepEqual(data,before);
  const restored=plan.changes[0].value as Task;
  const {completedAt,updatedAt,...rest}=restored;
  const {completedAt:oldCompletion,updatedAt:oldUpdate,...original}=latest;
  assert.deepEqual(rest,original);
  assert.equal(completedAt,null);
  assert.ok(Number.isFinite(Date.parse(updatedAt)));
  assert.equal(plan.changes.length,1);
});

test('a failed save leaves the valid entry available and a retry uses the newest task contents',()=>{
  const history=new CompletionHistory();history.record('a',now);
  const data=snapshot([task('a')]),failed=history.planUndo(data)!;
  assert.equal(history.size,1);
  // Do not commit because persistence failed; the user edits before retrying.
  data.tasks[0].notes='edited after failed save';
  const retry=history.planUndo(data)!;
  assert.deepEqual(retry.entry,failed.entry);
  assert.equal((retry.changes[0].value as Task).notes,'edited after failed save');
  assert.equal(history.size,1);
  history.commitUndo(retry.entry);
  assert.equal(history.size,0);
});

test('manual undo and remotely changed completion timestamps are skipped rather than overwritten',()=>{
  const history=new CompletionHistory();
  history.record('oldest',now);history.record('manual',now);history.record('remote',now);
  const data=snapshot([task('oldest'),task('manual',{completedAt:null}),task('remote',{completedAt:later})]);
  const plan=history.planUndo(data)!;
  assert.equal(plan.entry.taskId,'oldest');
  assert.equal(history.size,1);
  assert.deepEqual(plan.changes.map(c=>c.value.id),['oldest']);
  const changed=apply(data,plan.changes);
  assert.deepEqual(changed.tasks.find(t=>t.id==='remote'),data.tasks.find(t=>t.id==='remote'));
  assert.deepEqual(changed.tasks.find(t=>t.id==='manual'),data.tasks.find(t=>t.id==='manual'));
});

test('missing tasks, task tombstones and invalid parents are skipped without restoring or relocating anything',()=>{
  const invalid:((data:Snapshot)=>void)[]=[
    data=>{data.tasks=[];},
    data=>{data.tasks[0].deletedAt=now;},
    data=>{data.tasks[0].categoryId='missing';},
    data=>{data.categories.find(c=>c.id==='work')!.deletedAt=now;},
    data=>{data.tasks[0].sectionId='missing';},
    data=>{data.sections[0].deletedAt=now;},
    data=>{data.sections[0].categoryId='inbox';},
  ];
  for(const alter of invalid){
    const history=new CompletionHistory(),data=snapshot([task('a')]);history.record('a',now);alter(data);
    const before=structuredClone(data);
    assert.equal(history.planUndo(data),null);
    assert.equal(history.size,0);
    assert.deepEqual(data,before);
  }
});

test('recompleted tasks undo the latest local completion once and discard stale earlier entries',()=>{
  const history=new CompletionHistory();history.record('a',now);history.record('a',later);
  let data=snapshot([task('a',{completedAt:later})]);
  const plan=history.planUndo(data)!;
  assert.equal(plan.entry.completedAt,later);
  data=apply(data,plan.changes);history.commitUndo(plan.entry);
  assert.equal(history.planUndo(data),null);
  assert.equal(history.size,0);
});

test('committing a planned undo removes only that action even if a newer completion was recorded',()=>{
  const history=new CompletionHistory();history.record('a',now);
  const data=snapshot([task('a'),task('b',{completedAt:later})]),planned=history.planUndo(data)!;
  history.record('b',later);
  history.commitUndo(planned.entry);
  assert.equal(history.size,1);
  assert.equal(history.planUndo(data)!.entry.taskId,'b');
  history.commitUndo(planned.entry);
  assert.equal(history.size,1);
});

test('duplicate successful callbacks do not create duplicate entries and returned entries cannot mutate history',()=>{
  const history=new CompletionHistory();history.record('a',now);history.record('a',now);
  assert.equal(history.size,1);
  const data=snapshot([task('a')]),plan=history.planUndo(data)!;
  const original={...plan.entry};
  (plan.entry as {taskId:string}).taskId='different';
  history.commitUndo(plan.entry);
  assert.equal(history.size,1);
  assert.deepEqual(history.planUndo(data)!.entry,original);
  history.commitUndo(original);
  assert.equal(history.size,0);
});

test('history is bounded and evicts the oldest successful completions',()=>{
  const history=new CompletionHistory(2);
  history.record('a',now);history.record('b',now);history.record('c',now);
  let data=snapshot([task('a'),task('b'),task('c')]);
  assert.equal(history.size,2);
  for(const expected of ['c','b']){
    const plan=history.planUndo(data)!;
    assert.equal(plan.entry.taskId,expected);
    data=apply(data,plan.changes);history.commitUndo(plan.entry);
  }
  assert.equal(history.planUndo(data),null);
  assert.equal(data.tasks.find(t=>t.id==='a')!.completedAt,now);
  const defaultHistory=new CompletionHistory();
  for(let i=0;i<110;i++)defaultHistory.record(String(i),now);
  assert.equal(defaultHistory.size,100);
  for(const capacity of [0,-1,1.5,101,NaN])assert.throws(()=>new CompletionHistory(capacity),RangeError);
});

test('empty records and unknown commits leave valid history intact',()=>{
  const history=new CompletionHistory();
  history.record('',now);history.record('a','');
  assert.equal(history.size,0);
  history.record('a',now);
  const invalid:CompletionEntry={id:999,taskId:'a',completedAt:now};
  history.commitUndo(invalid);
  assert.equal(history.size,1);
  assert.equal(history.planUndo(snapshot([task('a')]))!.entry.taskId,'a');
});
