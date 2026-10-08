import assert from 'node:assert/strict';
import test from 'node:test';
import {visibleTasks} from '../src/domain';
import {tasksForTimeTable,tasksForUnplacedDay} from '../src/timetable';
import type {Snapshot,Task} from '../src/types';

const today='2026-10-02';
const task=(id:string,date:string|null,patch:Partial<Task>={}):Task=>({id,title:id,categoryId:'inbox',sectionId:null,notes:'',sortKey:id,scheduledDate:date,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:today,updatedAt:today,...patch});
const data:Snapshot={categories:[{id:'inbox',name:'수집함',sortKey:'0',createdAt:today,updatedAt:today,deletedAt:null}],sections:[],tasks:[task('overdue','2026-09-30',{scheduledStartMinute:540,scheduledEndMinute:600}),task('today',today),task('placed',today,{scheduledStartMinute:600,scheduledEndMinute:660}),task('future','2026-10-03'),task('undated',null,{deadlineDate:today}),task('done',today,{completedAt:today}),task('deleted',today,{deletedAt:today})]};

test('today timetable includes every active Today task and leaves overdue time ranges unplaced',()=>{
  const candidates=visibleTasks(data,'timetable',today,today);
  assert.deepEqual(new Set(candidates.map(t=>t.id)),new Set(visibleTasks(data,'today',today).map(t=>t.id)));
  const partition=tasksForTimeTable(candidates,today,'hide',today);
  assert.deepEqual(partition.placed.map(t=>t.id),['placed']);
  assert.deepEqual(new Set(partition.unplaced.map(t=>t.id)),new Set(['overdue','today','undated']));
  assert.equal(data.tasks[0].scheduledDate,'2026-09-30');
});

test('deadlines without planned dates and deadlines before future plans are eligible without duplicates',()=>{
 const tasks=[task('due-only',null,{deadlineDate:today}),task('past-due',null,{deadlineDate:'2026-10-01'}),task('future-plan','2026-10-03',{deadlineDate:today,scheduledStartMinute:600,scheduledEndMinute:630}),task('both',today,{deadlineDate:today}),task('future-due',null,{deadlineDate:'2026-10-03'}),task('no-date',null)];
 const snapshot={...data,tasks};
 const expected=new Set(['due-only','past-due','future-plan','both']);
 assert.deepEqual(new Set(visibleTasks(snapshot,'today',today).map(t=>t.id)),expected);
 assert.deepEqual(new Set(visibleTasks(snapshot,'timetable',today,today).map(t=>t.id)),expected);
 const partition=tasksForTimeTable(tasks,today,'hide',today);assert.deepEqual(new Set(partition.unplaced.map(t=>t.id)),expected);assert.equal(partition.placed.length,0);
 assert.deepEqual(new Set(tasksForTimeTable(tasks,'2026-10-03','hide',today).unplaced.map(t=>t.id)),new Set(['future-due']));
});

test('another date remains exact and completion preferences apply to both candidate groups',()=>{
  assert.deepEqual(visibleTasks(data,'timetable',today,'2026-10-03').map(t=>t.id),['future']);
  assert.deepEqual(tasksForTimeTable(data.tasks,'2026-10-03','hide',today).unplaced.map(t=>t.id),['future']);
  assert.ok(tasksForTimeTable(data.tasks,today,'strike',today).unplaced.some(t=>t.id==='done'));
});

test('placing an overdue task assigns it to the chosen day without a duplicate',()=>{
  const moved=data.tasks.map(t=>t.id==='overdue'?{...t,scheduledDate:today,scheduledStartMinute:720,scheduledEndMinute:780}:t);
  const partition=tasksForTimeTable(moved,today,'hide',today);
  assert.equal(partition.placed.filter(t=>t.id==='overdue').length,1);
  assert.equal(partition.unplaced.some(t=>t.id==='overdue'),false);
});

test('unplaced planning list uses the exact day, hides finished tasks, and preserves input order/data',()=>{
 const rows=[task('planned',today),task('due-only',null,{deadlineDate:today}),task('overdue','2026-10-01'),task('placed',today,{scheduledStartMinute:600,scheduledEndMinute:630}),task('done',today,{completedAt:today}),task('deleted',today,{deletedAt:today}),task('future-block','2026-10-03',{deadlineDate:today,scheduledStartMinute:600,scheduledEndMinute:630}),task('both',today,{deadlineDate:today}),task('invalid',today,{scheduledStartMinute:600,scheduledEndMinute:500}),task('no-date',null),task('future','2026-10-03')];
 const original=JSON.stringify(rows);assert.deepEqual(tasksForUnplacedDay(rows,today).map(t=>t.id),['planned','due-only','future-block','both','invalid']);assert.deepEqual(tasksForUnplacedDay(rows,'2026-10-03').map(t=>t.id),['future']);assert.equal(JSON.stringify(rows),original);
 const placed=rows.map(t=>t.id==='planned'?{...t,scheduledStartMinute:480,scheduledEndMinute:510}:t);assert.equal(tasksForUnplacedDay(placed,today).some(t=>t.id==='planned'),false);
 const unplaced=placed.map(t=>t.id==='planned'?{...t,scheduledStartMinute:null,scheduledEndMinute:null}:t);assert.equal(tasksForUnplacedDay(unplaced,today).some(t=>t.id==='planned'),true);
});
