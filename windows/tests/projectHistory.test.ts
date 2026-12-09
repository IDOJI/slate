import test from 'node:test';
import assert from 'node:assert/strict';
import {HISTORY_CATEGORY,projectEvents,readProjectEvent,withProjectHistory} from '../src/projectHistory';
import {regularData} from '../src/routines';
import {fromServerRow,toServerRow} from '../src/sync';
import type {Change,Snapshot,Task} from '../src/types';
const at='2026-10-04T01:00:00.000Z';
const task:Task={id:'task',categoryId:'project',sectionId:null,title:'조사',notes:'',sortKey:'1',createdAt:at,updatedAt:at,deletedAt:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null};
const start=():Snapshot=>({categories:[{id:'project',name:'새 앱',sortKey:'1',createdAt:at,updatedAt:at,deletedAt:null}],sections:[],tasks:[{...task}]});
function apply(data:Snapshot,changes:Change[]){const next=structuredClone(data);for(const c of changes){const rows=next[c.entity] as any[],i=rows.findIndex(x=>x.id===c.value.id);if(i<0)rows.push(c.value);else rows[i]=c.value;}return next;}
const change=(value:Task):Change[]=>[{entity:'tasks',value}];
test('completion adds hidden immutable snapshot in same mutation and sync format',()=>{
 const d=apply(start(),withProjectHistory(start(),change({...task,completedAt:at})));
 assert.equal(d.tasks.length,2);assert.equal(regularData(d).tasks.length,1);assert.equal(regularData(d).categories.length,1);
 const row=d.tasks.find(t=>t.categoryId===HISTORY_CATEGORY)!;assert.equal(readProjectEvent(row)!.projectName,'새 앱');assert.equal(readProjectEvent(row)!.title,'조사');assert.deepEqual(fromServerRow('tasks',toServerRow('tasks',row)).value,row);
});
test('rename move delete do not change or duplicate original completion',()=>{
 let d=apply(start(),withProjectHistory(start(),change({...task,completedAt:at})));
 const renamed={...d.tasks[0],title:'다른 이름',categoryId:'elsewhere',deletedAt:'2026-10-05T00:00:00Z'};
 d=apply(d,withProjectHistory(d,change(renamed)));const e=projectEvents(d,'project');assert.equal(e.length,1);assert.equal(e[0].event.title,'조사');assert.equal(projectEvents(d,'elsewhere').length,0);
});
test('reopening and recompletion retain all ordered events across restart',()=>{
 let d=apply(start(),withProjectHistory(start(),change({...task,completedAt:at})));
 d=apply(d,withProjectHistory(d,change({...d.tasks[0],completedAt:null,updatedAt:'2026-10-04T02:00:00Z'})));
 d=apply(d,withProjectHistory(d,change({...d.tasks[0],completedAt:'2026-10-04T03:00:00Z'})));
 assert.deepEqual(projectEvents(JSON.parse(JSON.stringify(d)),'project').map(e=>e.event.action),['completed','reopened','completed']);
});
test('unchanged completed timestamp, metadata and routine records never append events',()=>{
 let d=apply(start(),withProjectHistory(start(),change({...task,completedAt:at})));
 assert.equal(withProjectHistory(d,change({...d.tasks[0],title:'rename'})).length,1);
 assert.equal(withProjectHistory(d,change({...task,categoryId:'slate_routines_v1',completedAt:at})).length,1);
 const row=d.tasks[1];assert.equal(withProjectHistory(d,change({...row,completedAt:at})).length,1);
});
test('legacy completion fallback is marked and does not duplicate captured events',()=>{
 const legacy=start();legacy.tasks[0].completedAt=at;assert.equal(projectEvents(legacy,'project')[0].legacy,true);
 const d=apply(start(),withProjectHistory(start(),change({...task,completedAt:at})));assert.equal(projectEvents(d,'project').length,1);assert.equal(projectEvents(d,'project')[0].legacy,false);
});
test('malformed history records fail closed',()=>{assert.equal(readProjectEvent({...task,categoryId:HISTORY_CATEGORY,notes:'{}'}),null);});
