import test from 'node:test';
import assert from 'node:assert/strict';
import {readRoutine,regularData,routineDue,routineRows,saveRoutine,stepDone,toggleRoutineStep} from '../src/routines';
import {fromServerRow,toServerRow} from '../src/sync';
import type {Change,Snapshot} from '../src/types';
const empty=():Snapshot=>({categories:[],sections:[],tasks:[]});
function apply(d:Snapshot,changes:Change[]){const next=structuredClone(d);for(const c of changes){const rows=next[c.entity] as any[],i=rows.findIndex(r=>r.id===c.value.id);if(i<0)rows.push(c.value);else rows[i]=c.value;}return next;}
test('daily routines keep ordered steps separate from normal task data',()=>{
 const d=apply(empty(),saveRoutine(empty(),null,'운동','daily',[],'몸풀기\n달리기'));
 assert.equal(d.categories.length,1);assert.equal(routineRows(d).length,1);assert.deepEqual(readRoutine(d.tasks[0])!.steps.map(s=>s.title),['몸풀기','달리기']);assert.deepEqual(regularData(d),empty());assert(routineDue(readRoutine(d.tasks[0])!,'2026-09-14'));
});
test('weekday selection follows local calendar date including Sunday',()=>{
 const d=apply(empty(),saveRoutine(empty(),null,'정리','weekly',[0,1],'청소'));
 const r=readRoutine(d.tasks[0])!;assert(routineDue(r,'2026-09-13'));assert(routineDue(r,'2026-09-14'));assert(!routineDue(r,'2026-09-15'));
 assert.throws(()=>saveRoutine(d,null,'x','weekly',[],'x'));assert.throws(()=>saveRoutine(d,null,'x','daily',[],''));
});
test('completion belongs to each step and date, unchecking preserves row',()=>{
 let d=apply(empty(),saveRoutine(empty(),null,'운동','daily',[],'몸풀기\n달리기'));const task=d.tasks[0],r=readRoutine(task)!;
 d=apply(d,toggleRoutineStep(d,task.id,r.steps[0].id,'2026-09-14'));assert(stepDone(d,task.id,r.steps[0].id,'2026-09-14'));assert(!stepDone(d,task.id,r.steps[0].id,'2026-09-15'));assert(!stepDone(d,task.id,r.steps[1].id,'2026-09-14'));
 d=apply(d,toggleRoutineStep(d,task.id,r.steps[0].id,'2026-09-14'));assert.equal(d.tasks.length,2);assert(!stepDone(d,task.id,r.steps[0].id,'2026-09-14'));assert.deepEqual(regularData(d),empty());
});
test('editing and reordering unchanged steps keeps their completion identities',()=>{
 let d=apply(empty(),saveRoutine(empty(),null,'운동','daily',[],'몸풀기\n달리기'));const row=d.tasks[0],first=readRoutine(row)!.steps[0];
 d=apply(d,toggleRoutineStep(d,row.id,first.id,'2026-09-14'));d=apply(d,saveRoutine(d,row.id,'운동 수정','daily',[],'달리기\n몸풀기\n마무리'));
 assert.equal(readRoutine(d.tasks[0])!.steps[1].id,first.id);assert(stepDone(d,row.id,first.id,'2026-09-14'));
});
test('routine templates and daily records roundtrip through existing sync format',()=>{
 let d=apply(empty(),saveRoutine(empty(),null,'운동','daily',[],'몸풀기'));const row=d.tasks[0];d=apply(d,toggleRoutineStep(d,row.id,readRoutine(row)!.steps[0].id,'2026-09-14'));
 for(const task of d.tasks)assert.deepEqual(fromServerRow('tasks',toServerRow('tasks',task)).value,task);
});

test('renaming and moving equal-named steps preserves their own date records',()=>{
 const rows=[{id:'one',title:'낭독'},{id:'two',title:'낭독'}];
 let data=apply(empty(),saveRoutine(empty(),null,'공부','daily',[],rows));
 const original=data.tasks[0];
 data=apply(data,toggleRoutineStep(data,original.id,'one','2026-09-14'));
 data=apply(data,toggleRoutineStep(data,original.id,'two','2026-09-15'));
 const edited=[rows[1],{id:'one',title:'문장 낭독'}];
 data=apply(data,saveRoutine(data,original.id,'공부','daily',[],edited,original));
 assert.deepEqual(readRoutine(data.tasks[0])!.steps,edited);
 assert(stepDone(data,original.id,'one','2026-09-14'));
 assert(!stepDone(data,original.id,'two','2026-09-14'));
 assert(stepDone(data,original.id,'two','2026-09-15'));
 assert.throws(()=>saveRoutine(data,original.id,'공부','daily',[],rows,original),/루틴이 변경/);
 assert.throws(()=>saveRoutine(data,null,'공부','daily',[],[rows[0],rows[0]]));
});
