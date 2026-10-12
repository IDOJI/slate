import assert from 'node:assert/strict';
import test from 'node:test';
import {RECOVERY_CATEGORY,withRecoveryHistory,recoveryItems,planRecovery,readRecovery} from '../src/recovery';
import {regularData} from '../src/routines';
import {withProjectHistory} from '../src/projectHistory';
import type {Change,Snapshot,Task} from '../src/types';
const at='2026-10-09T00:00:00.000Z',later='2026-10-09T00:01:00.000Z';
const cat=(id:string)=>({id,name:id,sortKey:'1',createdAt:at,updatedAt:at,deletedAt:null});
const task=(patch:Partial<Task>={}):Task=>({id:'a',title:'Example task',notes:'Original notes',categoryId:'work',sectionId:'section',sortKey:'m0',createdAt:at,updatedAt:at,deletedAt:null,completedAt:null,deadlineDate:'2026-10-30',ddayEnabled:true,scheduledDate:'2026-10-10',scheduledStartMinute:600,scheduledEndMinute:630,...patch});
const snapshot=(t=task()):Snapshot=>({categories:[cat('inbox'),cat('work')],sections:[{...cat('section'),categoryId:'work'}],tasks:[t]});
function apply(data:Snapshot,changes:Change[]):Snapshot{const next=structuredClone(data);for(const c of changes){const rows=next[c.entity] as any[],i=rows.findIndex(r=>r.id===c.value.id);if(i<0)rows.push(c.value);else rows[i]=c.value;}return next;}
function remove(data:Snapshot,patch:Partial<Task>){return apply(data,withRecoveryHistory(data,[{entity:'tasks',value:{...data.tasks[0],...patch,updatedAt:later}}]));}

test('D-Day removal and recovery record persist in one batch and survive serialization/restart',()=>{
  let data=remove(snapshot(),{ddayEnabled:false});data=JSON.parse(JSON.stringify(data));const entries=recoveryItems(data);
  assert.equal(entries.length,1);assert.equal(entries[0].event.reason,'dday');assert.equal(entries[0].event.before.deadlineDate,'2026-10-30');
  assert.ok(data.categories.some(c=>c.id===RECOVERY_CATEGORY));assert.equal(regularData(data).tasks.length,1);assert.equal(regularData(data).categories.length,2);
  data=apply(data,planRecovery(data,entries[0]));assert.equal(data.tasks[0].ddayEnabled,true);assert.equal(data.tasks[0].deadlineDate,'2026-10-30');assert.equal(recoveryItems(data).length,0);assert.equal(data.tasks.filter(t=>t.id==='a').length,1);
});
test('D-Day recovery keeps newer title, notes, date and schedule edits',()=>{
  const data=remove(snapshot(),{ddayEnabled:false});Object.assign(data.tasks[0],{title:'New title',notes:'New notes',deadlineDate:'2026-11-02',scheduledStartMinute:660,scheduledEndMinute:690});
  const next=apply(data,planRecovery(data,recoveryItems(data)[0]));assert.equal(next.tasks[0].title,'New title');assert.equal(next.tasks[0].notes,'New notes');assert.equal(next.tasks[0].deadlineDate,'2026-11-02');assert.equal(next.tasks[0].scheduledStartMinute,660);
});
test('clearing the D-Day date can restore the original date but does not overwrite a later date',()=>{
  const data=remove(snapshot(),{ddayEnabled:false,deadlineDate:null});const item=recoveryItems(data)[0];
  assert.equal((planRecovery(data,item).find(c=>c.value.id==='a')!.value as Task).deadlineDate,'2026-10-30');
  data.tasks[0].deadlineDate='2026-12-01';assert.throws(()=>planRecovery(data,item),/충돌/);assert.equal(data.tasks[0].deadlineDate,'2026-12-01');
});
test('deletion restores the same ID, contents and precise original container without restoring siblings',()=>{
  const data=remove(snapshot(),{deletedAt:later});data.categories[1].deletedAt=later;data.sections[0].deletedAt=later;data.tasks.push(task({id:'sibling',deletedAt:later}));
  const item=recoveryItems(data).find(i=>i.event.taskId==='a')!,next=apply(data,planRecovery(data,item));
  assert.equal(next.tasks[0].deletedAt,null);assert.equal(next.tasks[0].categoryId,'work');assert.equal(next.tasks[0].sectionId,'section');assert.equal(next.tasks[0].sortKey,'m0');assert.equal(next.tasks[0].notes,'Original notes');assert.equal(next.categories[1].deletedAt,null);assert.equal(next.sections[0].deletedAt,null);assert.equal(next.tasks.find(t=>t.id==='sibling')!.deletedAt,later);
});
test('existing trash from older clients remains recoverable without duplicate records',()=>{
  const data=snapshot(task({deletedAt:later})),entry=recoveryItems(data)[0];assert.equal(entry.legacy,true);assert.equal(apply(data,planRecovery(data,entry)).tasks[0].deletedAt,null);
  const recorded=remove(snapshot(),{deletedAt:later});assert.equal(recoveryItems(recorded).length,1);
});
test('completion recovery preserves project history and newer fields',()=>{
  const data=snapshot(),changes=withProjectHistory(data,withRecoveryHistory(data,[{entity:'tasks',value:{...data.tasks[0],completedAt:later,updatedAt:later}}]));
  let next=apply(data,changes);assert.ok(next.tasks.some(t=>t.categoryId==='slate_history_v1'));next.tasks[0].notes='New memo';
  next=apply(next,planRecovery(next,recoveryItems(next)[0]));assert.equal(next.tasks[0].completedAt,null);assert.equal(next.tasks[0].notes,'New memo');
});
test('ordinary edits, registration, new tasks and internal records do not generate recovery entries',()=>{
  for(const patch of [{title:'edit'},{ddayEnabled:true},{completedAt:null}]){const data=snapshot();assert.equal(withRecoveryHistory(data,[{entity:'tasks',value:{...data.tasks[0],...patch}}]).length,1);}
  const data=snapshot();assert.equal(withRecoveryHistory(data,[{entity:'tasks',value:task({id:'new',completedAt:later})}]).length,1);
  const internal=snapshot(task({categoryId:'slate_history_v1'}));assert.equal(withRecoveryHistory(internal,[{entity:'tasks',value:{...internal.tasks[0],deletedAt:later}}]).length,1);
});
test('Cmd-Z or manual restore consumes the corresponding recovery record atomically',()=>{
  const data=remove(snapshot(),{ddayEnabled:false});const next=apply(data,withRecoveryHistory(data,[{entity:'tasks',value:{...data.tasks[0],ddayEnabled:true,updatedAt:at}}]));
  assert.equal(recoveryItems(next).length,0);assert.ok(readRecovery(next.tasks.find(t=>t.categoryId===RECOVERY_CATEGORY)!)!.restoredAt);
});
test('stale recovery requests cannot overwrite newer deletion/completion actions',()=>{
  for(const patch of [{deletedAt:later},{completedAt:later}]){const data=remove(snapshot(),patch),item=recoveryItems(data)[0];Object.assign(data.tasks[0],Object.fromEntries(Object.keys(patch).map(k=>[k,'2026-10-10T00:00:00.000Z'])));assert.throws(()=>planRecovery(data,item),/충돌/);}
});
test('failed persistence does not consume an entry and plans are side-effect-free',()=>{
  const data=remove(snapshot(),{ddayEnabled:false}),copy=structuredClone(data),item=recoveryItems(data)[0];planRecovery(data,item);assert.deepEqual(data,copy);assert.equal(recoveryItems(data).length,1);assert.ok(planRecovery(data,item).length>0);
});
test('record creation never duplicates large task notes; malformed records are ignored',()=>{
  const data=remove(snapshot(task({notes:'x'.repeat(200000)})),{ddayEnabled:false}),record=data.tasks.find(t=>t.categoryId===RECOVERY_CATEGORY)!;assert.ok(record.notes.length<2000);
  record.notes='{broken';assert.equal(readRecovery(record),null);assert.deepEqual(recoveryItems(data),[]);
});
test('search and repeated removals select the latest actionable record, not another same-title task',()=>{
  let data=remove(snapshot(),{ddayEnabled:false});const first=recoveryItems(data)[0];data=apply(data,withRecoveryHistory(data,planRecovery(data,first)));data=remove(data,{ddayEnabled:false});
  assert.equal(recoveryItems(data,'work').length,1);assert.equal(recoveryItems(data,'absent').length,0);assert.notEqual(recoveryItems(data)[0].id,first.id);assert.throws(()=>planRecovery(data,first),/이미 복원/);
});
