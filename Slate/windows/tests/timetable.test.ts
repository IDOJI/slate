import assert from 'node:assert/strict';
import test from 'node:test';
import {createTimeRange,minuteLabel,moveTimeRange,positionOverlaps,resizeTimeRange,tasksForTimeTable,tasksForCarryOver,validTimeRange} from '../src/timetable';
import type {Task} from '../src/types';
const task=(id:string,patch:Partial<Task>={}):Task=>({id,title:id,notes:'',categoryId:'inbox',sectionId:null,sortKey:id,scheduledDate:'2026-09-11',scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:'2026-09-11T00:00:00Z',updatedAt:'2026-09-11T00:00:00Z',...patch});

test('time ranges allow day boundaries but reject partial, reversed and noninteger values',()=>{
  assert.ok(validTimeRange(0,1440));assert.ok(validTimeRange(1439,1440));
  for(const [a,b] of [[null,null],[null,60],[0,null],[-1,60],[60,60],[70,60],[0,1441],[1.5,60]])assert.equal(validTimeRange(a,b),false);
  assert.equal(minuteLabel(0),'00:00');assert.equal(minuteLabel(1440),'24:00');assert.equal(minuteLabel(65),'01:05');
});
test('drop snapping preserves duration and clamps both ends inside the selected day',()=>{
  assert.deepEqual(moveTimeRange(542,60),{start:540,end:600});
  assert.deepEqual(moveTimeRange(-45,90),{start:0,end:90});
  assert.deepEqual(moveTimeRange(1438,60),{start:1380,end:1440});
  assert.deepEqual(moveTimeRange(1000,1440),{start:0,end:1440});
  assert.deepEqual(createTimeRange(1425),{start:1425,end:1440});
  assert.deepEqual(createTimeRange(1155),{start:1155,end:1185});
});
test('resize keeps the start and produces valid times at both limits',()=>{
  assert.deepEqual(resizeTimeRange(540,632),{start:540,end:630});
  assert.deepEqual(resizeTimeRange(540,500),{start:540,end:555});
  assert.deepEqual(resizeTimeRange(1439,1600),{start:1439,end:1440});
});
test('top resize keeps the end while expanding/shrinking in 15-minute steps',()=>{
  assert.deepEqual(resizeTimeRange(512,600,'start'),{start:510,end:600});
  assert.deepEqual(resizeTimeRange(578,600,'start'),{start:585,end:600});
  assert.deepEqual(resizeTimeRange(610,600,'start'),{start:585,end:600});
  assert.deepEqual(resizeTimeRange(-40,600,'start'),{start:0,end:600});
  assert.deepEqual(resizeTimeRange(1500,1440,'start'),{start:1425,end:1440});
  assert.deepEqual(resizeTimeRange(40,10,'start'),{start:0,end:10});
});
test('daily task partition respects hidden completion and does not mutate input',()=>{
  const input=[task('placed',{scheduledStartMinute:540,scheduledEndMinute:600}),task('unplaced'),task('done',{completedAt:'2026-09-11T01:00:00Z',scheduledStartMinute:600,scheduledEndMinute:630}),task('other',{scheduledDate:'2026-09-12'}),task('deleted',{deletedAt:'2026-09-11T01:00:00Z'})];
  const before=JSON.stringify(input);
  const hidden=tasksForTimeTable(input,'2026-09-11');
  assert.deepEqual(hidden.placed.map(x=>x.id),['placed']);assert.deepEqual(hidden.unplaced.map(x=>x.id),['unplaced']);
  assert.deepEqual(tasksForTimeTable(input,'2026-09-11','strike').placed.map(x=>x.id),['placed','done']);assert.equal(JSON.stringify(input),before);
});
test('touching events share one column while overlaps occupy distinct columns',()=>{
  const result=positionOverlaps([{id:'a',start:540,end:600},{id:'b',start:570,end:630},{id:'c',start:630,end:660}]);
  assert.deepEqual(result.map(x=>[x.id,x.column,x.columns]),[['a',0,2],['b',1,2],['c',0,1]]);
});
test('a chain of overlaps shares the cluster width and reuses free columns',()=>{
  const result=positionOverlaps([{id:'a',start:0,end:60},{id:'b',start:30,end:90},{id:'c',start:60,end:120},{id:'d',start:75,end:105}]);
  assert.deepEqual(result.map(x=>[x.id,x.column,x.columns]),[['a',0,3],['b',1,3],['c',0,3],['d',2,3]]);
  for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++)if(result[i].start<result[j].end&&result[j].start<result[i].end)assert.notEqual(result[i].column,result[j].column);
});
test('layout is deterministic, skips invalid entries and retains original input order',()=>{
  const input=[{id:'z',start:60,end:90},{id:'a',start:60,end:90},{id:'bad',start:90,end:70}];
  assert.deepEqual(positionOverlaps(input).map(x=>x.id),['a','z']);assert.deepEqual(input.map(x=>x.id),['z','a','bad']);
});

 test('carry-over includes overdue planned dates and deadlines regardless of prior placement, but excludes today placed',()=>{
 const day='2026-09-12';const rows=[task('late',{scheduledStartMinute:600,scheduledEndMinute:675}),task('early',{scheduledStartMinute:480,scheduledEndMinute:510}),task('unplaced'),task('done',{scheduledStartMinute:480,scheduledEndMinute:510,completedAt:day}),task('deleted',{scheduledStartMinute:480,scheduledEndMinute:510,deletedAt:day}),task('today',{scheduledDate:day,scheduledStartMinute:480,scheduledEndMinute:510}),task('future',{scheduledDate:'2026-09-13',scheduledStartMinute:480,scheduledEndMinute:510}),task('invalid',{scheduledStartMinute:600,scheduledEndMinute:500})];
 const before=JSON.stringify(rows);assert.deepEqual(tasksForCarryOver(rows,day).map(t=>t.id),['early','late','invalid','unplaced']);assert.equal(JSON.stringify(rows),before);
 });

test('deadline-only carry-over becomes placed today without rewriting the overdue deadline',()=>{const old=task('mail',{scheduledDate:null,deadlineDate:'2026-09-10'});assert.deepEqual(tasksForCarryOver([old],'2026-09-12').map(t=>t.id),['mail']);assert.deepEqual(tasksForCarryOver([{...old,scheduledDate:'2026-09-12',scheduledStartMinute:540,scheduledEndMinute:570}],'2026-09-12'),[]);});
