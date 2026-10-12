import assert from 'node:assert/strict';
import test from 'node:test';
import {ddayCalendarColors,ddayCalendarLabel,ddayCalendarLayout,parseDdayDisplay,shiftDdayMonth} from '../src/ddayCalendarModel';
import type {Task} from '../src/types';
const stamp='2026-10-09T00:00:00.000Z',today='2026-10-09';
const item=(id:string,deadlineDate:string|null,patch:Partial<Task>={}):Task=>({id,title:id,notes:'Preserve',categoryId:'inbox',sectionId:null,sortKey:'a',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate,ddayEnabled:true,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null,...patch});

test('future periods are inclusive, continuous and clipped to week boundaries',()=>{
  const data=[item('future','2026-10-22')],original=structuredClone(data),layout=ddayCalendarLayout(data,'2026-10',today),segments=layout.weeks.flatMap(week=>week.segments);
  assert.equal(layout.weeks.length,5);assert.deepEqual(segments.map(segment=>[segment.start,segment.end,segment.column,segment.span]),[['2026-10-09','2026-10-11',4,3],['2026-10-12','2026-10-18',0,7],['2026-10-19','2026-10-22',0,4]]);
  assert.equal(segments.reduce((sum,segment)=>sum+segment.span,0),14);assert.equal(segments[0].starts,true);assert.equal(segments.at(-1)!.ends,true);assert.equal(segments.filter(segment=>segment.deadline).length,1);assert.deepEqual(data,original);
});
test('a today reference occupies exactly one day and a past reference reaches today',()=>{
  const layout=ddayCalendarLayout([item('today',today),item('past','2026-10-01')],'2026-10',today),segments=layout.weeks.flatMap(week=>week.segments);
  const same=segments.filter(segment=>segment.task.id==='today');assert.equal(same.length,1);assert.equal(same[0].span,1);assert.equal(same[0].starts,true);assert.equal(same[0].ends,true);assert.equal(same[0].deadline,true);
  const past=segments.filter(segment=>segment.task.id==='past');assert.equal(past[0].start,'2026-10-01');assert.equal(past.at(-1)!.end,today);assert.equal(past.every(segment=>segment.past),true);assert.equal(past[0].deadline,true);assert.equal(past.at(-1)!.deadline,false);
});
test('long intervals continue through every week of intervening months with a stable lane',()=>{
  const tasks=[item('long','2027-09-29'),item('short','2026-10-22')],layout=ddayCalendarLayout(tasks,'2027-01',today);
  assert.equal(layout.items.length,1);assert.equal(layout.weeks.every(week=>week.segments[0].span===7),true);assert.equal(layout.weeks.every(week=>week.segments[0].lane===0),true);assert.equal(layout.weeks.every(week=>!week.segments[0].starts&&!week.segments[0].ends&&!week.segments[0].deadline),true);
  const october=ddayCalendarLayout(tasks,'2027-10',today);assert.equal(october.weeks[0].segments[0].end,'2027-09-29');assert.equal(october.weeks.slice(1).every(week=>week.segments.length===0),true);
  assert.equal(ddayCalendarLayout(tasks,'2027-11',today).items.length,0);
});
test('month grid uses Monday-first four to six weeks across leap years and year boundaries',()=>{
  const cases:[string,string,number][]=[['2021-02','2021-02-01',4],['2024-02','2024-01-29',5],['2026-08','2026-07-27',6],['2027-01','2026-12-28',5]];
  for(const [month,start,count] of cases){const layout=ddayCalendarLayout([],month,today);assert.equal(layout.weeks.length,count);assert.equal(layout.weeks[0].start,start);assert.equal(layout.weeks.every(week=>week.days.length===7),true);}
  assert.equal(shiftDdayMonth('2026-12',1),'2027-01');assert.equal(shiftDdayMonth('2027-01',-1),'2026-12');
});
test('non-D-Day, invalid dates and deleted tasks never appear; data is untouched',()=>{
  const tasks=[item('regular','2026-10-10',{ddayEnabled:false}),item('no-date',null),item('invalid','2026-02-30'),item('deleted','2026-10-11',{deletedAt:stamp}),item('valid','2026-10-12')],before=structuredClone(tasks);
  assert.deepEqual(ddayCalendarLayout(tasks,'2026-10',today).items.map(task=>task.id),['valid']);assert.deepEqual([...ddayCalendarColors(tasks).keys()],['valid']);assert.deepEqual(tasks,before);
});
test('each item has its own color even in the same category; input order does not change colors',()=>{
  const tasks=Array.from({length:40},(_,index)=>item('reference-'+index,'2027-01-01')),colors=ddayCalendarColors(tasks);
  assert.equal(new Set(colors.values()).size,40);assert.deepEqual(colors,ddayCalendarColors([...tasks].reverse()));
  const selected=tasks[6];assert.equal(colors.get(selected.id),ddayCalendarColors(tasks).get(selected.id));
});
test('labels and saved view validation handle today, past, future and corrupt preferences',()=>{
  assert.equal(ddayCalendarLabel(today,today),'D-Day');assert.equal(ddayCalendarLabel('2026-10-22',today),'D-13');assert.equal(ddayCalendarLabel('2026-10-01',today),'D+8');
  assert.equal(parseDdayDisplay('calendar'),'calendar');for(const value of [null,undefined,'timeline','broken',{}])assert.equal(parseDdayDisplay(value),'timeline');
  assert.throws(()=>ddayCalendarLayout([],'2026-13',today),RangeError);assert.throws(()=>ddayCalendarLayout([],'2026-10','2026-02-30'),RangeError);
});
