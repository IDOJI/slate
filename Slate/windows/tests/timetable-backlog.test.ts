import assert from 'node:assert/strict';
import test from 'node:test';
import {tasksForCarryOver,tasksForTimeTable,tasksForUnplacedDay,timetableCandidates,tasksForCarryOverPlacement,planCarryOverToToday} from '../src/timetable';
import type {Snapshot,Task} from '../src/types';
const today='2026-10-14',old='2026-09-28';
const task=(id:string,patch:Partial<Task>={}):Task=>({id,title:id,categoryId:'work',sectionId:'section',notes:'keep',sortKey:id,scheduledDate:old,deadlineDate:null,scheduledStartMinute:null,scheduledEndMinute:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:old,updatedAt:old,...patch});
const rows=[task('old-unplaced'),task('old-placed',{scheduledStartMinute:600,scheduledEndMinute:630}),task('past-due-placed-today',{scheduledDate:today,deadlineDate:old,scheduledStartMinute:540,scheduledEndMinute:570}),task('past-due-unplaced-today',{scheduledDate:today,deadlineDate:old}),task('past-due-only',{scheduledDate:null,deadlineDate:old}),task('future-plan-past-due',{scheduledDate:'2026-10-15',deadlineDate:old,scheduledStartMinute:600,scheduledEndMinute:630}),task('today-only',{scheduledDate:today}),task('future-only',{scheduledDate:'2026-10-15'}),task('done',{completedAt:today}),task('deleted',{deletedAt:today}),task('archived-section',{sectionId:'archived'}),task('wrong-parent',{categoryId:'inbox'}),task('archived-category',{categoryId:'archived',sectionId:null})];
const data:Snapshot={categories:[{id:'inbox',name:'Inbox',sortKey:'0',createdAt:old,updatedAt:old,deletedAt:null},{id:'work',name:'Work',sortKey:'1',createdAt:old,updatedAt:old,deletedAt:null},{id:'archived',name:'Archived',sortKey:'2',createdAt:old,updatedAt:old,deletedAt:today}],sections:[{id:'section',name:'Section',categoryId:'work',sortKey:'0',createdAt:old,updatedAt:old,deletedAt:null},{id:'archived',name:'Archived',categoryId:'work',sortKey:'1',createdAt:old,updatedAt:old,deletedAt:today}],tasks:rows};
test('previous incomplete includes past dates with old/future placement but excludes valid placement today',()=>{
 const before=JSON.stringify(data),pool=timetableCandidates(data),ids=new Set(tasksForCarryOver(pool,today).map(t=>t.id));
 assert.deepEqual(ids,new Set(['old-unplaced','old-placed','past-due-unplaced-today','past-due-only','future-plan-past-due']));assert.equal(ids.size,5);assert.equal(JSON.stringify(data),before);
});
test('full candidate pool does not populate the selected-day grid or Today unplaced with unrelated tasks',()=>{
 const pool=timetableCandidates(data);
 assert.deepEqual(tasksForTimeTable(pool,today,'hide',today).placed.map(t=>t.id),['past-due-placed-today']);
 assert.deepEqual(tasksForUnplacedDay(pool,today).map(t=>t.id),['past-due-unplaced-today','today-only']);
 assert.deepEqual(tasksForTimeTable(pool,'2026-10-15','hide',today).placed.map(t=>t.id),['future-plan-past-due']);
});
test('placing removes an overdue task; removing its block restores it without changing deadline or content',()=>{
 const original=rows.find(t=>t.id==='past-due-only')!,placed={...original,scheduledDate:today,scheduledStartMinute:660,scheduledEndMinute:690};
 assert.deepEqual(tasksForCarryOver([placed],today),[]);
 const unplaced={...placed,scheduledStartMinute:null,scheduledEndMinute:null};
 assert.deepEqual(tasksForCarryOver([unplaced],today).map(t=>t.id),[original.id]);assert.deepEqual(tasksForCarryOver([{...unplaced,completedAt:today}],today),[]);assert.deepEqual(tasksForCarryOver([{...unplaced,completedAt:null}],today).map(t=>t.id),[original.id]);assert.equal(placed.deadlineDate,old);assert.equal(placed.notes,original.notes);
});

test('only complete valid today blocks count as placement, including the end-of-day boundary',()=>{
 const rows=[task('partial',{scheduledDate:today,deadlineDate:old,scheduledStartMinute:600}),task('invalid',{scheduledDate:today,deadlineDate:old,scheduledStartMinute:630,scheduledEndMinute:600}),task('midnight',{scheduledDate:today,deadlineDate:old,scheduledStartMinute:1410,scheduledEndMinute:1440})];
 assert.deepEqual(new Set(tasksForCarryOver(rows,today).map(t=>t.id)),new Set(['partial','invalid']));
});

test('automatic carry-over reuses actual past placements only, including midnight boundaries',()=>{
 const pool=[...timetableCandidates(data),task('midnight-old',{scheduledStartMinute:0,scheduledEndMinute:15}),task('end-old',{scheduledStartMinute:1410,scheduledEndMinute:1440}),task('invalid-old',{scheduledStartMinute:630,scheduledEndMinute:600})];
 assert.deepEqual(new Set(tasksForCarryOverPlacement(pool,today).map(t=>t.id)),new Set(['old-placed','midnight-old','end-old']));
});

test('automatic placement changes only the date and update timestamp of eligible clicked IDs in one plan',()=>{
 const before=structuredClone(data),at=today+'T09:00:00.000Z',ids=rows.map(t=>t.id),changes=planCarryOverToToday(data,[...ids,...ids],today,at);
 assert.equal(changes.length,1);assert.equal(changes[0].entity,'tasks');const value=changes[0].value as Task,original=rows.find(t=>t.id===value.id)!;
 assert.equal(value.id,'old-placed');assert.equal(value.scheduledDate,today);assert.equal(value.updatedAt,at);assert.deepEqual({...value,scheduledDate:original.scheduledDate,updatedAt:original.updatedAt},original);assert.deepEqual(data,before);
 const applied={...data,tasks:data.tasks.map(t=>t.id===value.id?value:t)};assert.deepEqual(planCarryOverToToday(applied,ids,today),[]);assert.deepEqual(planCarryOverToToday(data,[],today),[]);
});

test('latest completion, placement, parent lifecycle and time edits are respected before the queued plan writes',()=>{
 const id='old-placed';for(const patch of [{completedAt:today},{deletedAt:today},{scheduledDate:today},{scheduledDate:'2026-10-15'},{scheduledStartMinute:null}])assert.deepEqual(planCarryOverToToday({...data,tasks:rows.map(t=>t.id===id?{...t,...patch}:t)},[id],today),[]);
 const legacy={...data,categories:data.categories.map(c=>c.id==='work'?{...c,sortKey:'~project-legacy-v1:2026-10-13T00:00:00.000Z|001'}:c)};assert.deepEqual(planCarryOverToToday(legacy,[id],today),[]);
 const edited={...data,tasks:rows.map(t=>t.id===id?{...t,scheduledStartMinute:615,scheduledEndMinute:690,notes:'Latest memo'}:t)},saved=planCarryOverToToday(edited,[id],today)[0].value as Task;assert.equal(saved.scheduledStartMinute,615);assert.equal(saved.scheduledEndMinute,690);assert.equal(saved.notes,'Latest memo');
});

test('overlapping old blocks keep their exact times and do not move an existing today block',()=>{
 const overlap=task('overlap',{scheduledStartMinute:600,scheduledEndMinute:660}),input={...data,tasks:[...rows,overlap]};
 const changes=planCarryOverToToday(input,['old-placed','overlap'],today);assert.equal(changes.length,2);assert(changes.every(c=>(c.value as Task).scheduledStartMinute===600));assert(!changes.some(c=>c.value.id==='past-due-placed-today'));
});
