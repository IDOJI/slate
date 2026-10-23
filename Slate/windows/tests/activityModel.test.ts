import assert from 'node:assert/strict';
import test from 'node:test';
import {activityEvents,activityText,filterActivity,loadActivity,type ActivityRow,type ActivityChange} from '../src/activityModel';
import {withProjectHistory} from '../src/projectHistory';
import type {Snapshot,Task} from '../src/types';
const at='2026-10-23T01:00:00.000Z';
const base={createdAt:at,updatedAt:at,deletedAt:null,sortKey:'1'};
const task:Task={...base,id:'task',title:'Review analysis',categoryId:'work',sectionId:'analysis',notes:'Private memo must not appear',completedAt:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false};
const data:Snapshot={categories:[{...base,id:'work',name:'Renamed area'},{...base,id:'personal',name:'Personal'}],sections:[{...base,id:'analysis',categoryId:'work',name:'Analysis'}],tasks:[task]};
const before={areaId:'work',areaName:'Original area',listId:'analysis',listName:'Analysis'},after={areaId:'personal',areaName:'Personal',listId:null,listName:null};
function row(position:number,change:Partial<ActivityChange>,kind:ActivityRow['kind']='change'):ActivityRow{return {position,at,kind,label:'할 일 소속 변경',changes:[{entity:'tasks',id:task.id,before:task,after:{...task,categoryId:'personal',sectionId:null},fields:['categoryId','sectionId'],context:{before,after},exactNames:true,...change}]};}
test('membership changes are discoverable in both areas and retain captured names',()=>{
 const events=activityEvents([row(1,{})],data);assert.equal(events.length,1);assert.deepEqual(events[0].actions,['소속 변경']);assert.equal(events[0].details[0],'Original area / Analysis → Personal');
 for(const area of ['work','personal'])assert.equal(filterActivity(events,{area,query:'',from:'',to:''}).length,1);
 assert.equal(filterActivity(events,{area:'all',query:'analysis',from:'',to:''}).length,1);
});
test('completion order, inverse actions and existing completions are deduplicated without inventing work time',()=>{
 const completed={...task,completedAt:at},changes=withProjectHistory(data,[{entity:'tasks',value:completed}]);
 const snapshot={...data,categories:[...data.categories,...changes.filter(c=>c.entity==='categories').map(c=>c.value as Snapshot['categories'][number])],tasks:[completed,...changes.filter(c=>c.entity==='tasks'&&c.value.id!==task.id).map(c=>c.value as Task)]};
 const events=activityEvents([row(3,{after:completed,fields:['completedAt'],context:{before,after:before}})],snapshot);assert.equal(events.filter(e=>e.actions.includes('할 일 완료')).length,1);assert.equal(events[0].legacy,false);
 const inverse=activityEvents([row(4,{before:completed,after:task,fields:['completedAt'],context:{before,after:before}},'undo')],data);assert.deepEqual(inverse[0].actions,['완료 취소']);assert.equal(inverse[0].kind,'undo');
 const fallback=activityEvents([],snapshot);assert.equal(fallback.length,1);assert.equal(fallback[0].legacy,true);
});
test('subtask progress is explicit, note bodies are absent and housekeeping rebalance rows stay quiet',()=>{
 const a={...task,subtasks:[{id:'a',title:'Check endpoint',completed:false}]},b={...a,subtasks:[{id:'a',title:'Check endpoint',completed:true}]};
 const events=activityEvents([row(1,{before:a,after:b,fields:['notes'],context:{before,after:before}}),row(2,{after:task,fields:['sortKey'],context:{before,after:before}})],data);
 assert.equal(events.length,1);assert.deepEqual(events[0].actions,['하위 할 일 완료']);assert.deepEqual(events[0].details,['Check endpoint']);
 const combined=activityEvents([row(3,{before:a,after:{...b,subtasks:[{id:'a',title:'Revised endpoint',completed:true}]},fields:['notes'],context:{before,after:before}})],data);assert.deepEqual(combined[0].actions,['하위 할 일 수정','하위 할 일 완료']);
 const text=activityText(events,s=>s,s=>s);assert(!text.includes(task.notes));assert(text.includes('실제 작업 시간은 아닙니다.'));
});
test('filtered text exports the whole result, numbered chronologically, and keeps multiline titles on one line',()=>{
 const rows=Array.from({length:125},(_,i)=>row(i+1,{after:{...task,title:`Item ${i}\nline`,completedAt:at},fields:['completedAt'],context:{before,after:before}}));
 const events=activityEvents(rows.reverse(),data),filtered=filterActivity(events,{area:'work',query:'item',from:'2026-10-22',to:'2026-10-24'}),text=activityText(filtered,s=>s,s=>s);
 assert.equal(filtered.length,125);assert(text.includes('125.'));assert(text.indexOf('Item 0 line')<text.indexOf('Item 124 line'));assert(!text.includes('Item 0\nline'));
 assert.equal(filterActivity(events,{area:'all',query:'',from:'2026-10-24',to:''}).length,0);
});
test('pagination is anchored, crosses empty projected pages, and refuses a looping or failed page',async()=>{
 const calls:unknown[]=[],pages=[{anchor:101,rows:[row(101,{})],nextBefore:101},{anchor:101,rows:[],nextBefore:null}];
 const loaded=await loadActivity(async args=>{calls.push(args);return pages.shift()!;});assert.equal(loaded.length,1);assert.deepEqual(calls,[{},{anchor:101,before:101}]);
 await assert.rejects(loadActivity(async()=>({anchor:1,rows:[row(1,{})],nextBefore:1})),/INVALID_ACTIVITY/);
 let first=true;await assert.rejects(loadActivity(async()=>{if(!first)throw new Error('read failed');first=false;return {anchor:2,rows:[row(2,{})],nextBefore:2};}),/read failed/);
 await assert.rejects(loadActivity(async()=>{throw Error('must not read');},()=>true),/CANCELLED/);
});
