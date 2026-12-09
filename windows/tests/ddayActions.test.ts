import assert from 'node:assert/strict';
import test from 'node:test';
import {canCompleteTask,canUseTaskQuickActions,planDdayRemoval,ddayTogglePatch} from '../src/ddayActions';
import {CompletionHistory} from '../src/completionHistory';
import type {Snapshot,Task} from '../src/types';

const stamp='2026-10-09T00:00:00.000Z';
const task:Task={id:'reference',categoryId:'work',sectionId:null,title:'Reference date',notes:'Keep the notes',sortKey:'a',scheduledDate:'2026-10-10',scheduledStartMinute:600,scheduledEndMinute:660,deadlineDate:'2026-11-01',ddayEnabled:true,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null};
const snapshot=():Snapshot=>({categories:[{id:'work',name:'Work',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[{...task}]});

test('D-Day default uses a future or past scheduled day, preserving the task and its time',()=>{
  for(const day of ['2026-10-22','2026-10-01']){
    const source={...task,ddayEnabled:false,deadlineDate:null,scheduledDate:day},before=structuredClone(source);
    const patch=ddayTogglePatch(source,'2026-10-12');
    assert.deepEqual(patch,{ddayEnabled:true,deadlineDate:day});assert.deepEqual(source,before);
    assert.equal({...source,...patch}.scheduledStartMinute,600);
  }
});

test('D-Day toggling preserves an explicit deadline, defaults undated tasks to today and never adds dates when disabling',()=>{
  assert.deepEqual(ddayTogglePatch({...task,ddayEnabled:false},'2026-10-12'),{ddayEnabled:true});
  assert.deepEqual(ddayTogglePatch({...task,ddayEnabled:false,deadlineDate:null,scheduledDate:null},'2026-10-12'),{ddayEnabled:true,deadlineDate:'2026-10-12'});
  assert.deepEqual(ddayTogglePatch({...task,deadlineDate:null},'2026-10-12'),{ddayEnabled:false});
});

test('D-Day view keeps flag-removal protection separate from completion actions',()=>{
  for(const view of ['dday','trash','recovery'])assert.equal(canUseTaskQuickActions(view),false);
  for(const view of ['inbox','today','upcoming','calendar','category:work'])assert.equal(canUseTaskQuickActions(view),true);
});

test('confirmed exclusion only changes membership and update time; original task and date remain',()=>{
  const data=snapshot(),before=structuredClone(data),updatedAt='2026-10-09T00:01:00.000Z',plan=planDdayRemoval(data,task.id,updatedAt)!;
  assert.equal(plan.changes.length,1);assert.equal(plan.changes[0].entity,'tasks');
  assert.deepEqual(plan.before,task);assert.deepEqual(plan.after,{...task,ddayEnabled:false,updatedAt});assert.deepEqual(data,before);
});

test('latest queued edits survive removal rather than being overwritten by the opened menu',()=>{
  const data=snapshot();Object.assign(data.tasks[0],{title:'Newer title',notes:'Newer notes',deadlineDate:'2027-01-01',scheduledDate:'2026-12-01',sortKey:'z'});
  const plan=planDdayRemoval(data,task.id)!;
  assert.equal(plan.after.title,'Newer title');assert.equal(plan.after.notes,'Newer notes');assert.equal(plan.after.deadlineDate,'2027-01-01');assert.equal(plan.after.scheduledDate,'2026-12-01');assert.equal(plan.after.sortKey,'z');
});

test('already excluded, missing, deleted or invalid-parent items produce no mutation',()=>{
  const edits:((data:Snapshot)=>void)[]=[data=>{data.tasks=[];},data=>{data.tasks[0].ddayEnabled=false;},data=>{data.tasks[0].deletedAt=stamp;},data=>{data.categories[0].deletedAt=stamp;},data=>{data.tasks[0].sectionId='missing';}];
  for(const edit of edits){const data=snapshot();edit(data);const before=structuredClone(data);assert.equal(planDdayRemoval(data,task.id),null);assert.deepEqual(data,before);}
});

test('record after successful save supports Command+Z and preserves later edits; failed undo can retry',()=>{
  const data=snapshot(),history=new CompletionHistory(),plan=planDdayRemoval(data,task.id)!;
  assert.equal(history.size,0);data.tasks[0]=plan.after;history.recordDday(plan.before,plan.after);
  data.tasks[0]={...data.tasks[0],notes:'Later note',deadlineDate:'2027-02-02'};
  const failed=history.planUndo(data)!;assert.equal(history.size,1);
  const retry=history.planUndo(data)!;assert.deepEqual(retry.entry,failed.entry);
  assert.deepEqual(retry.changes[0].value,{...data.tasks[0],ddayEnabled:true,updatedAt:(retry.changes[0].value as Task).updatedAt});
  history.commitUndo(retry.entry);assert.equal(history.size,0);
});

test('D-Day supports completion while trash and recovery remain protected',()=>{
 for(const view of ['dday','inbox','today','upcoming','calendar','timetable','category:work','completed'])assert.equal(canCompleteTask(view),true);
 for(const view of ['trash','recovery'])assert.equal(canCompleteTask(view),false);
 assert.equal(canUseTaskQuickActions('dday'),false);
});
