import assert from 'node:assert/strict';
import test from 'node:test';
import {progressGroups, readChoices, readLinks, workKey} from '../src/progressModel';
import type {Category, Section, Snapshot, Task} from '../src/types';

const today = '2026-12-12', stamp = today+'T00:00:00.000Z';
const base = {createdAt: stamp, updatedAt: stamp, sortKey: '100', deletedAt: null};
const project = (id: string): Category => ({...base,id,name:id});
const section = (id: string): Section => ({...base,id,name:id,categoryId:'beta'});
const task = (id: string, patch: Partial<Task> = {}): Task => ({
  ...base,id,title:id,categoryId:'beta',sectionId:'one',scheduledDate:null,deadlineDate:null,
  scheduledStartMinute:null,scheduledEndMinute:null,notes:'',ddayEnabled:false,completedAt:null,...patch,
});
const data = (tasks: Task[]): Snapshot => ({
  categories:['alpha','beta','inbox'].map(project), sections:[section('one'),section('two')], tasks,
});
const key = workKey('beta','one');

test('a group is represented once even across multiple dates, and retains an unscheduled queue',()=>{
  const source = data([task('late',{deadlineDate:'2026-12-10', scheduledDate:'2026-12-01'}),
    task('free'), task('future',{scheduledDate:'2026-12-23'}), task('done',{completedAt:stamp}),
    task('today',{scheduledDate:today,scheduledStartMinute:510,scheduledEndMinute:540}),
    task('parallel',{sectionId:'two'}),task('loose',{sectionId:null}),task('elsewhere',{categoryId:'alpha',sectionId:null})]);
  const copy=structuredClone(source);
  const {rows,remaining}=progressGroups(source,today,'name',{});
  assert.equal(rows.length,4);
  assert.equal(remaining,7);
  assert.equal(rows[0].key,key);
  assert.equal(rows[0].completed,1);
  assert.deepEqual(rows[0].tasks.map(t=>t.id),['late','today','free','future']);
  assert.deepEqual(source,copy);
});

test('pinning or switching tasks keeps time slots, ownership and earliest deadline intact',()=>{
  const source=data([task('timed',{scheduledDate:today,scheduledStartMinute:480,scheduledEndMinute:510,deadlineDate:today}),
    task('chosen'), task('first',{categoryId:'alpha',sectionId:null,scheduledDate:today})]);
  const before=structuredClone(source);
  const choices=readChoices(JSON.stringify({[key]:{current:'chosen',pinned:true}}));
  const {rows}=progressGroups(source,today,'name',choices);
  assert.equal(rows[0].key,key);
  assert.equal(rows[0].tasks[0].id,'chosen');
  assert.equal(rows[0].nearest?.id,'timed');
  assert.deepEqual(source,before);
  source.tasks[1].completedAt=stamp;
  assert.equal(progressGroups(source,today,'name',choices).rows[0].tasks[0].id,'timed');
  source.tasks[1].completedAt=null;
  source.tasks[1].sectionId='two';
  assert.equal(progressGroups(source,today,'name',choices).rows[0].tasks[0].id,'timed');
  source.tasks[0].completedAt=stamp;
  assert(!progressGroups(source,today,'name',choices).rows.some(g=>g.key===key));
});

test('map links prefer ready work and unblock after predecessor completion',()=>{
  const source=data([task('requires',{deadlineDate:today}),task('ready'),task('prior',{sectionId:'two'})]);
  const edges=readLinks(JSON.stringify({edges:[['prior','requires'],['missing','ready'],null,['invalid']]}));
  const result=progressGroups(source,today,'name',{},edges);
  assert.equal(result.rows[0].tasks[0].id,'ready');
  assert.equal(result.blockers.get('requires')?.[0].id,'prior');
  source.tasks[2].completedAt=stamp;
  assert.equal(progressGroups(source,today,'name',{},edges).rows[0].tasks[0].id,'requires');
});

test('ignore stale groups, archived and internal projects, completed groups and invalid deadlines',()=>{
  const source=data([task('gone',{deletedAt:stamp}),task('orphan',{sectionId:'x'}),
    task('archived',{categoryId:'archive',sectionId:null}),task('internal',{categoryId:'slate_system',sectionId:null}),
    task('wrong-owner',{categoryId:'alpha'}),task('completed',{completedAt:stamp}),
    task('bad-date',{sectionId:null,categoryId:'inbox',deadlineDate:'2026-02-30'})]);
  source.categories.push({...project('archive'),sortKey:'~project-legacy-v1:'+stamp+'|1'},project('slate_system'));
  const result=progressGroups(source,today,'manual',{});
  assert.equal(result.remaining,1);
  assert.equal(result.rows[0].nearest,null);
  assert.equal(result.rows[0].project.id,'inbox');
  assert.throws(()=>readChoices('{"unknown":{"pinned":"true"}}'));
  assert.notEqual(workKey('a::b','c'),workKey('a','b::c'));
});
