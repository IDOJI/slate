import test from 'node:test';
import assert from 'node:assert/strict';
import {extendSelection,moveSelection} from '../src/taskSelection';
import {createCategory,newTask} from '../src/domain';
import type {Snapshot,Task} from '../src/types';
test('range handles empty, missing anchors, boundaries and reversal',()=>{
 assert.deepEqual(extendSelection([],null,null,1).ids,[]);
 assert.deepEqual(extendSelection(['a','b','c'],'b','b',1).ids,['b','c']);
 assert.deepEqual(extendSelection(['a','b','c'],'c','b',-1).ids,['b']);
 assert.deepEqual(extendSelection(['a','b','c'],'b','b',-1).ids,['a','b']);
 assert.deepEqual(extendSelection(['a','b'],null,null,-1).ids,['b']);
 assert.deepEqual(extendSelection(['a','b'],'b','gone',-1).ids,['a','b']);
});
function fixture(){
 const data:Snapshot={categories:[],sections:[],tasks:[]};
 const a=createCategory(data,'Source');data.categories.push(a);const b=createCategory(data,'Target');data.categories.push(b);
 for(const [name,categoryId] of [['one',a.id],['two',a.id],['existing',b.id]])data.tasks.push(newTask(data,{categoryId,sectionId:null},name).task);
 return {data,a,b};
}
test('move appends in selected order preserving dates notes completion and source data',()=>{
 const {data,b}=fixture();data.tasks[0].notes='keep';data.tasks[0].deadlineDate='2026-10-01';data.tasks[0].ddayEnabled=true;data.tasks[0].sectionId='old-section';
 const before=structuredClone(data);const changes=moveSelection(data,[data.tasks[1].id,data.tasks[0].id],b.id);
 assert.deepEqual(data,before);const moved=changes.map(c=>c.value as Task);
 assert.deepEqual(moved.map(t=>t.title),['two','one']);assert(moved[0].sortKey>data.tasks[2].sortKey);assert(moved[1].sortKey>moved[0].sortKey);
 assert.equal(moved[1].notes,'keep');assert.equal(moved[1].deadlineDate,'2026-10-01');assert.equal(moved[1].sectionId,null);
 assert.deepEqual(moveSelection(data,[data.tasks[2].id],b.id),[]);
});
test('exhausted order space rebalances and deleted targets are rejected',()=>{
 const {data,b}=fixture();data.tasks[2].sortKey=(10n**30n-1n).toString();
 const changes=moveSelection(data,[data.tasks[0].id,data.tasks[1].id],b.id);
 assert.equal(changes.length,3);assert.equal(new Set(changes.map(c=>c.value.sortKey)).size,3);
 b.deletedAt=new Date().toISOString();assert.throws(()=>moveSelection(data,[data.tasks[0].id],b.id));
});
