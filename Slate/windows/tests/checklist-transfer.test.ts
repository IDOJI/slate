import test from 'node:test';
import assert from 'node:assert/strict';
import {placeChecklistItems} from '../src/checklistEditing';
import {transferChecklistItems} from '../src/checklistTransfer';
import {formatTaskNotes,parseTaskNotes} from '../src/subtasks';
import type {Task,Snapshot} from '../src/types';

const items=['a','b','c','d','e'].map((id,index)=>({id,title:id,completed:index===1}));
const notes={memo:'source',subtasks:items,tags:['work']};
const stamp='2026-12-01T09:00:00.000Z';
const source:Task={id:'source',categoryId:'inbox',sectionId:null,title:'Source',notes:formatTaskNotes(notes),scheduledDate:null,
 scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,createdAt:stamp,updatedAt:stamp,completedAt:null,deletedAt:null,sortKey:'1'};
const target={...source,id:'target',title:'Target',notes:'target memo'};
const data:Snapshot={categories:[{id:'inbox',name:'Inbox',createdAt:stamp,updatedAt:stamp,deletedAt:null,sortKey:'1'}],sections:[],tasks:[source,target]};

test('block reorder counts the insertion boundary after removing selected rows',()=>{
 assert.deepEqual(placeChecklistItems(notes,['d','b'],0)?.subtasks.map(item=>item.id),['b','d','a','c','e']);
 assert.deepEqual(placeChecklistItems(notes,['a','c'],5)?.subtasks.map(item=>item.id),['b','d','e','a','c']);
 assert.equal(placeChecklistItems(notes,['b','c'],2),null);
 assert.equal(placeChecklistItems(notes,['missing'],3),null);
});
test('transfer prepares one pair of protected updates, retaining metadata and source order',()=>{
 const result=transferChecklistItems(data,'source','target',['d','b'],source.notes);
 assert.equal(result.length,2);
 const [from,to]=result.map(change=>parseTaskNotes((change.value as Task).notes));
 assert.deepEqual(from,{...notes,subtasks:[items[0],items[2],items[4]]});
 assert.deepEqual(to,{memo:'target memo',subtasks:[items[1],items[3]]});
 assert.deepEqual(result.map(change=>change.before),data.tasks);
 assert.throws(()=>transferChecklistItems(data,'source','target',['a'],'old notes'));
 assert.throws(()=>transferChecklistItems(data,'source','target',['a','missing'],source.notes));
});
test('transfer rejects an inaccessible target, overflow, collisions and linked chapters as a whole',()=>{
 for(const replacement of [{...target,deletedAt:stamp},{...target,categoryId:'missing'},
  {...target,notes:source.notes},{...target,notes:formatTaskNotes({memo:'',subtasks:Array.from({length:99},(_,i)=>({...items[0],id:'target'+i}))})}]){
  assert.throws(()=>transferChecklistItems({...data,tasks:[source,replacement]},'source','target',['b','c'],source.notes));
 }
 const linked={...source,notes:formatTaskNotes({...notes,subtasks:[items[0],{...items[1],studyCheck:{status:'done',at:stamp}}]})};
 assert.throws(()=>transferChecklistItems({...data,tasks:[linked,target]},'source','target',['a','b'],linked.notes));
});
