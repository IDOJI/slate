import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareTimeBlockTask} from '../src/timeBlockCreation';
import type {Snapshot} from '../src/types';
const stamp='2026-11-01T00:00:00.000Z',day='2026-11-01';
const data:Snapshot={categories:['inbox','work'].map(id=>({id,name:id,sortKey:id,createdAt:stamp,updatedAt:stamp,deletedAt:null})),sections:[],tasks:[]};
const context={categoryId:'work',sectionId:null,newSectionName:' SOPHAS ',scheduledDate:day,scheduledStartMinute:930,scheduledEndMinute:960};
test('new group and timed task form one pure mutation, preserving dates, tags and title',()=>{
 const before=structuredClone(data),result=prepareTimeBlockTask(data,context,'Application #study @today',day);
 const section=result.changes.find(c=>c.entity==='sections')!;
 assert.equal('name' in section.value?section.value.name:null,'SOPHAS');assert.equal(result.task.sectionId,section.value.id);assert.equal(result.task.categoryId,'work');
 assert.equal(result.task.scheduledDate,day);assert.equal(result.task.scheduledStartMinute,930);assert.equal(result.task.scheduledEndMinute,960);assert.match(result.task.notes,/study/);
 assert.equal(result.changes.length,2);assert.deepEqual(data,before);
});
test('latest matching group is reused without creating a stale-preview duplicate',()=>{
 const row={id:'existing',categoryId:'work',name:'ＳＯＰＨＡＳ',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null};
 const result=prepareTimeBlockTask({...data,sections:[row]},context,'Application',day);
 assert.equal(result.task.sectionId,row.id);assert.equal(result.changes.filter(c=>c.entity==='sections').length,0);
});
test('invalid/reserved names and unavailable projects fail without changing the snapshot',()=>{
 const original=structuredClone(data);
 for(const name of [' ','x'.repeat(81),'bad\u0001name'])assert.throws(()=>prepareTimeBlockTask(data,{...context,newSectionName:name},'Application',day));
 assert.throws(()=>prepareTimeBlockTask({...data,sections:[{id:'deleted',categoryId:'work',name:'SOPHAS',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:stamp}]},context,'Application',day));
 assert.throws(()=>prepareTimeBlockTask(data,{...context,categoryId:'missing'},'Application',day));
 assert.throws(()=>prepareTimeBlockTask(data,context,'',day));assert.deepEqual(data,original);
});
test('explicit project directive clears the pending group instead of applying it to another project',()=>{
 const result=prepareTimeBlockTask(data,context,'Application ##inbox',day);
 assert.equal(result.task.categoryId,'inbox');assert.equal(result.task.sectionId,null);assert.equal(result.changes.filter(c=>c.entity==='sections').length,0);
});
