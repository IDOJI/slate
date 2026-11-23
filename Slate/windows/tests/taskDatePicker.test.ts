import assert from 'node:assert/strict';
import test from 'node:test';
import {isTaskDateShortcut,pickerDay,pickerKeyDate,pickerMonth,planTaskScheduledDate,validPickerDate} from '../src/taskDatePickerModel';
import type {Snapshot,Task} from '../src/types';
const stamp='2026-11-11T00:00:00Z';
const task:Task={id:'task',categoryId:'inbox',sectionId:null,title:'Synthetic task',notes:'memo',scheduledDate:'2026-12-31',deadlineDate:'2027-02-03',scheduledStartMinute:600,scheduledEndMinute:630,ddayEnabled:true,completedAt:null,sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null};
const data:Snapshot={categories:[{id:'inbox',name:'Inbox',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[task]};
test('calendar arrows cross month/year/leap boundaries and move by a whole week',()=>{
  assert.equal(pickerKeyDate('2026-12-31','ArrowRight'),'2027-01-01');
  assert.equal(pickerKeyDate('2027-01-01','ArrowLeft'),'2026-12-31');
  assert.equal(pickerKeyDate('2028-02-28','ArrowDown'),'2028-03-06');
  assert.equal(pickerKeyDate('2028-03-01','ArrowUp'),'2028-02-23');
  assert.equal(pickerKeyDate('2028-02-28','ArrowRight'),'2028-02-29');
  assert.equal(pickerKeyDate('2026-11-11','Home'),'2026-11-09');assert.equal(pickerKeyDate('2026-11-11','End'),'2026-11-15');
});
test('month navigation clamps the day, handles leap years and stays within date bounds',()=>{
  assert.equal(pickerMonth('2026-01-31',1),'2026-02-28');assert.equal(pickerMonth('2028-03-31',-1),'2028-02-29');
  assert.equal(pickerKeyDate('2026-12-31','PageDown'),'2027-01-31');
  assert.equal(pickerKeyDate('0001-01-01','ArrowLeft'),'0001-01-01');assert.equal(pickerDay('9999-12-31',1),null);
  assert.equal(pickerMonth('0001-01-31',-1),'0001-01-01');assert.equal(pickerMonth('9999-12-01',1),'9999-12-31');
  for(const day of ['2026-02-29','2026-04-31','2026-1-01','0000-01-01','bad'])assert.equal(validPickerDate(day),false);
  assert.equal(validPickerDate('0001-01-01'),true);assert.equal(validPickerDate('2028-02-29'),true);
});
test('physical Command Shift C works with Korean input but ignores other platforms/modifiers/IME/repeat',()=>{
  const event={key:'ㅊ',code:'KeyC',metaKey:true,ctrlKey:false,shiftKey:true,altKey:false,isComposing:false,repeat:false};
  assert.equal(isTaskDateShortcut(event,true),true);assert.equal(isTaskDateShortcut(event,false),false);
  for(const patch of [{metaKey:false},{ctrlKey:true},{shiftKey:false},{altKey:true},{isComposing:true},{repeat:true},{code:'KeyX',key:'x'}])assert.equal(isTaskDateShortcut({...event,...patch},true),false);
});
test('Windows uses physical Control Shift C and leaves copy, Mac modifiers and IME alone',()=>{
  const event={key:'ㅊ',code:'KeyC',metaKey:false,ctrlKey:true,shiftKey:true,altKey:false,isComposing:false,repeat:false};
  assert.equal(isTaskDateShortcut(event,false),true);assert.equal(isTaskDateShortcut(event,true),false);
  for(const patch of [{ctrlKey:false},{metaKey:true},{shiftKey:false},{altKey:true},{isComposing:true},{repeat:true},{code:'KeyX',key:'x'}])assert.equal(isTaskDateShortcut({...event,...patch},false),false);
});
test('saving only changes the chosen task date and timestamp, preserving latest memo, deadline and time',()=>{
  const original=structuredClone(data),latest={...data,tasks:[{...task,title:'Latest title',notes:'Latest memo'}]};
  const changes=planTaskScheduledDate(latest,task.id,'2027-01-01',task.scheduledDate);assert.equal(changes.length,1);
  const next=changes[0].value as Task;assert.deepEqual({...next,scheduledDate:task.scheduledDate,updatedAt:stamp},latest.tasks[0]);
  assert.deepEqual(data,original);assert.deepEqual(planTaskScheduledDate(data,task.id,task.scheduledDate!,task.scheduledDate),[]);
});
test('changed dates, missing/deleted tasks and unavailable parents reject without mutation',()=>{
  const original=structuredClone(data);
  assert.throws(()=>planTaskScheduledDate(data,task.id,'2027-01-01',null),/다른 곳/);
  assert.throws(()=>planTaskScheduledDate(data,task.id,'bad',task.scheduledDate));
  for(const snapshot of [{...data,tasks:[]},{...data,tasks:[{...task,deletedAt:stamp}]},{...data,categories:[]},{...data,tasks:[{...task,sectionId:'missing'}]}])assert.throws(()=>planTaskScheduledDate(snapshot,task.id,'2027-01-01',task.scheduledDate));
  assert.deepEqual(data,original);
});
