import assert from 'node:assert/strict';
import test from 'node:test';
import {googleTaskId,prepareGoogleTask,type GoogleTaskSource} from '../src/googleImport';
import type {Snapshot} from '../src/types';
const now='2026-09-11T00:00:00.000Z';
const data:Snapshot={categories:[{id:'inbox',name:'수집함',sortKey:'a0',createdAt:now,updatedAt:now,deletedAt:null}],sections:[],tasks:[]};
const source:GoogleTaskSource={calendarId:'calendar@example.com',eventId:'event-1',date:'2026-09-11',title:'원래 제목 #문자 @오늘 $30',notes:'회의 내용',startMinute:600,endMinute:645};
test('Google event IDs remain stable across imports and differ by calendar, occurrence and date',async()=>{
  const id=await googleTaskId(source.calendarId,source.eventId,source.date);assert.equal(id,await googleTaskId(source.calendarId,source.eventId,source.date));
  assert.notEqual(id,await googleTaskId('another',source.eventId,source.date));assert.notEqual(id,await googleTaskId(source.calendarId,'another',source.date));assert.notEqual(id,await googleTaskId(source.calendarId,source.eventId,'2026-09-12'));
});
test('Google import keeps literal title symbols and creates an ordinary timed task in one mutation',async()=>{
  const result=prepareGoogleTask(data,source,await googleTaskId(source.calendarId,source.eventId,source.date));
  assert.equal(result.task.title,source.title);assert.equal(result.task.scheduledDate,source.date);assert.equal(result.task.scheduledStartMinute,600);assert.equal(result.task.scheduledEndMinute,645);assert.equal(result.task.ddayEnabled,false);assert(result.task.notes.includes(source.notes!));assert.equal(result.changes.length,1);assert(result.created);
});
test('Repeated import preserves local edits and never revives an independently trashed imported task',async()=>{
  const id=await googleTaskId(source.calendarId,source.eventId,source.date),first=prepareGoogleTask(data,source,id);
  const edited={...first.task,title:'내가 바꾼 제목',deletedAt:now};const result=prepareGoogleTask({...data,tasks:[edited]},source,id);assert.equal(result.created,false);assert.deepEqual(result.changes,[]);assert.deepEqual(result.task,edited);
});
test('All-day imports have a date without time and invalid dates or partial times cannot create anything',async()=>{
  const id=await googleTaskId(source.calendarId,source.eventId,source.date);const allDay=prepareGoogleTask(data,{...source,startMinute:null,endMinute:null},id);assert.equal(allDay.task.scheduledStartMinute,null);assert.equal(allDay.task.scheduledEndMinute,null);
  assert.throws(()=>prepareGoogleTask(data,{...source,date:'2026-02-30'},id));assert.throws(()=>prepareGoogleTask(data,{...source,endMinute:null},id));assert.throws(()=>prepareGoogleTask(data,{...source,endMinute:1441},id));assert.equal(data.tasks.length,0);
});
