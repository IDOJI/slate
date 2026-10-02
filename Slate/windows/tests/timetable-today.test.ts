import assert from 'node:assert/strict';
import test from 'node:test';
import {visibleTasks} from '../src/domain';
import {tasksForTimeTable} from '../src/timetable';
import type {Snapshot,Task} from '../src/types';

const today='2026-10-02';
const task=(id:string,date:string|null,patch:Partial<Task>={}):Task=>({id,title:id,categoryId:'inbox',sectionId:null,notes:'',sortKey:id,scheduledDate:date,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:today,updatedAt:today,...patch});
const data:Snapshot={categories:[{id:'inbox',name:'수집함',sortKey:'0',createdAt:today,updatedAt:today,deletedAt:null}],sections:[],tasks:[task('overdue','2026-09-30',{scheduledStartMinute:540,scheduledEndMinute:600}),task('today',today),task('placed',today,{scheduledStartMinute:600,scheduledEndMinute:660}),task('future','2026-10-03'),task('undated',null,{deadlineDate:today}),task('done',today,{completedAt:today}),task('deleted',today,{deletedAt:today})]};

test('today timetable includes every active Today task and leaves overdue time ranges unplaced',()=>{
  const candidates=visibleTasks(data,'timetable',today,today);
  assert.deepEqual(new Set(candidates.map(t=>t.id)),new Set(visibleTasks(data,'today',today).map(t=>t.id)));
  const partition=tasksForTimeTable(candidates,today,'hide',today);
  assert.deepEqual(partition.placed.map(t=>t.id),['placed']);
  assert.deepEqual(new Set(partition.unplaced.map(t=>t.id)),new Set(['overdue','today']));
  assert.equal(data.tasks[0].scheduledDate,'2026-09-30');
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
