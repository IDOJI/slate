import assert from 'node:assert/strict';
import test from 'node:test';
import {moveTaskInView,taskGroupKey,visibleTasks} from '../src/domain';
import type {Change,Snapshot,Task} from '../src/types';

const date='2026-09-29T00:00:00.000Z';
const row=(id:string,key:number,completed=false,sectionId='kom'):Task=>({id,categoryId:'work',sectionId,title:id,notes:'',sortKey:String(key).padStart(30,'0'),scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:'2026-09-29',ddayEnabled:false,completedAt:completed?date:null,createdAt:date,updatedAt:date,deletedAt:null});
const initial=():Snapshot=>({categories:[{id:'work',name:'Work',sortKey:'1',createdAt:date,updatedAt:date,deletedAt:null}],sections:[{id:'kom',categoryId:'work',name:'KOM',sortKey:'1',createdAt:date,updatedAt:date,deletedAt:null},{id:'other',categoryId:'work',name:'Other',sortKey:'2',createdAt:date,updatedAt:date,deletedAt:null}],tasks:[row('done-a',50,true),row('done-b',20,true),row('open-a',10),row('open-b',40),row('elsewhere',5,false,'other')]});
function apply(data:Snapshot,changes:Change[]):Snapshot{const next=structuredClone(data);for(const change of changes){const rows=next[change.entity] as Task[];const index=rows.findIndex(row=>row.id===change.value.id);assert.ok(index>=0);rows[index]=change.value as Task;}return next;}
const order=(data:Snapshot)=>visibleTasks(data,'category:work','2026-09-29','2026-09-29','','strike').filter(row=>row.sectionId==='kom').map(row=>row.id);

test('first Ctrl+Up moves exactly one visible row despite unrelated stored keys',()=>{
 let data=initial();
 assert.deepEqual(order(data),['done-a','done-b','open-a','open-b']);
 const changes=moveTaskInView(data,'open-b',-1,'category:work','2026-09-29','2026-09-29','','strike');
 assert.equal(changes.length,4);
 data=apply(data,changes);data.manualTaskGroups=[taskGroupKey(data.tasks[0])];
 assert.deepEqual(order(data),['done-a','done-b','open-b','open-a']);
 assert.equal(data.tasks.find(row=>row.id==='elsewhere')?.sortKey,'000000000000000000000000000005');
 const next=moveTaskInView(data,'open-b',-1,'category:work','2026-09-29','2026-09-29','','strike');
 assert.equal(next.length,2);
 data=apply(data,next);
 assert.deepEqual(order(data),['done-a','open-b','done-b','open-a']);
});

test('hidden completed rows do not absorb a visible step and section edges do nothing',()=>{
 let data=initial();
 const changes=moveTaskInView(data,'open-b',-1,'category:work');
 data=apply(data,changes);data.manualTaskGroups=[taskGroupKey(data.tasks[0])];
 assert.deepEqual(visibleTasks(data,'category:work').filter(row=>row.sectionId==='kom').map(row=>row.id),['open-b','open-a']);
 assert.deepEqual(moveTaskInView(data,'open-b',-1,'category:work'),[]);
 assert.deepEqual(moveTaskInView(data,'elsewhere',1,'category:work'),[]);
});
