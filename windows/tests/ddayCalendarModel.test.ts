import assert from 'node:assert/strict';
import test from 'node:test';
import {dayDifference} from '../src/domain';
import {ddayCalendarColors,ddayCategoryColors,ddayCalendarLabel,ddayCalendarLayout,ddayCalendarWeekLayout,ddayCalendarFocusDate,ddayWeekStart,ddayDeadlineGroups,ddayCalendarSummary,ddayUpcomingItems,parseDdayCalendarMode,parseDdayDisplay,shiftDdayMonth} from '../src/ddayCalendarModel';
import type {Category,Task} from '../src/types';
const stamp='2026-10-09T00:00:00.000Z',today='2026-10-09';
const item=(id:string,deadlineDate:string|null,patch:Partial<Task>={}):Task=>({id,title:id,notes:'Preserve',categoryId:'inbox',sectionId:null,sortKey:'a',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate,ddayEnabled:true,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null,...patch});

test('opening targets a real deadline, including another month, selected and past-only references',()=>{
 const tasks=[item('past','2026-09-01'),item('later','2027-01-20'),item('next','2026-11-25'),item('invalid','2026-02-30')],before=structuredClone(tasks);
 assert.equal(ddayCalendarFocusDate(tasks,today),'2026-11-25');
 assert.equal(ddayCalendarFocusDate(tasks,today,'later'),'2027-01-20');
 assert.equal(ddayCalendarFocusDate(tasks,today,null,'2027-01'),'2027-01-20');
 assert.equal(ddayCalendarFocusDate(tasks,today,null,'2026-12'),'2026-12-01');
 assert.equal(ddayCalendarFocusDate([tasks[0]],today),'2026-09-01');
 assert.equal(ddayCalendarFocusDate([],today),today);assert.equal(ddayWeekStart('2026-11-01'),'2026-10-26');assert.deepEqual(tasks,before);
});

test('continuous weeks cross month/year/leap boundaries once with continuous period lanes',()=>{
 for(const start of ['2026-12-21','2024-02-19']){
  const tasks=[item('long','2027-03-15'),item('other','2027-01-15')],layout=ddayCalendarWeekLayout(tasks,start,26,'2023-01-01');
  const days=layout.weeks.flatMap(w=>w.days);assert.equal(new Set(days).size,26*7);
  assert.equal(dayDifference(days.at(-1)!,days[0]),26*7-1);
  for(let i=1;i<layout.weeks.length;i++)assert.equal(dayDifference(layout.weeks[i].start,layout.weeks[i-1].start),7);
  assert(layout.weeks.every(w=>w.segments.length<=3));
 }
 const layout=ddayCalendarWeekLayout([item('span','2027-01-05')],'2026-12-28',3,'2026-12-29');
 assert.deepEqual(layout.weeks.flatMap(w=>w.segments.map(s=>[s.start,s.end,s.lane])),[['2026-12-29','2027-01-03',0],['2027-01-04','2027-01-05',0]]);
 assert.throws(()=>ddayCalendarWeekLayout([],'2026-10-01',4,today),RangeError);
});

test('future periods are inclusive, continuous and clipped to week boundaries',()=>{
  const data=[item('future','2026-10-22')],original=structuredClone(data),layout=ddayCalendarLayout(data,'2026-10',today),segments=layout.weeks.flatMap(week=>week.segments);
  assert.equal(layout.weeks.length,5);assert.deepEqual(segments.map(segment=>[segment.start,segment.end,segment.column,segment.span]),[['2026-10-09','2026-10-11',4,3],['2026-10-12','2026-10-18',0,7],['2026-10-19','2026-10-22',0,4]]);
  assert.equal(segments.reduce((sum,segment)=>sum+segment.span,0),14);assert.equal(segments[0].starts,true);assert.equal(segments.at(-1)!.ends,true);assert.equal(segments.filter(segment=>segment.deadline).length,1);assert.deepEqual(data,original);
});
test('today and past deadlines remain accessible without default periods; only selected past reaches today',()=>{
  const tasks=[item('today',today),item('past','2026-10-01')],layout=ddayCalendarLayout(tasks,'2026-10',today);
  assert.equal(layout.weeks.flatMap(w=>w.segments).length,0);assert.equal(layout.deadlines.get(today)?.length,1);assert.equal(layout.deadlines.get('2026-10-01')?.length,1);
  const past=ddayCalendarLayout(tasks,'2026-10',today,'past').weeks.flatMap(w=>w.segments);assert.equal(past[0].start,'2026-10-01');assert.equal(past.at(-1)!.end,today);assert.equal(past.every(segment=>segment.past),true);assert.equal(past[0].deadline,true);assert.equal(past.at(-1)!.deadline,false);
});

test('deadline grouping is independent of capped periods and respects selected/manual/ID order',()=>{
 const tasks=Array.from({length:10},(_,i)=>item(`item-${i}`,'2026-10-20',{sortKey:String(9-i)})),before=structuredClone(tasks);
 const groups=ddayDeadlineGroups(tasks,'item-5');assert.equal(groups.get('2026-10-20')!.length,10);assert.deepEqual(groups.get('2026-10-20')!.slice(0,3).map(t=>t.id),['item-5','item-9','item-8']);
 const layout=ddayCalendarLayout(tasks,'2026-10','2026-10-16');for(const week of layout.weeks.filter(w=>w.candidateCount)){assert.equal(week.segments.length,3);assert.equal(week.hiddenPeriods.length,7);assert.equal(new Set([...week.segments.map(s=>s.task.id),...week.hiddenPeriods.map(t=>t.id)]).size,10);}
 assert.equal(layout.deadlines.get('2026-10-20')!.length,10);assert.deepEqual(tasks,before);
});

test('hidden selection is promoted in every intersecting week and continuing items retain lanes',()=>{
 const tasks=Array.from({length:10},(_,i)=>item(`long-${i}`,'2026-11-20'));
 const layout=ddayCalendarLayout(tasks,'2026-10','2026-10-16','long-9'),active=layout.weeks.filter(w=>w.candidateCount);
 for(const week of active){assert.equal(week.segments.length,3);assert(week.segments.some(s=>s.task.id==='long-9'));assert.equal(week.hiddenPeriods.length,7);}
 for(const segment of active[0].segments)assert(active.every(w=>w.segments.find(s=>s.task.id===segment.task.id)?.lane===segment.lane));
 assert.equal(active.flatMap(w=>w.segments).some(s=>s.deadline),false);
 const next=ddayCalendarLayout(tasks,'2026-11','2026-10-16','long-9');assert.equal(next.weeks.flatMap(w=>w.segments).filter(s=>s.task.id==='long-9'&&s.deadline).length,1);
});

test('deadline-only mode changes no deadlines, cells, order or selected item',()=>{
 const tasks=[item('a','2026-10-20'),item('b','2026-10-20'),item('c','2026-10-20'),item('past','2026-09-28')];
 const both=ddayCalendarLayout(tasks,'2026-10','2026-10-16','c'),deadlines=ddayCalendarLayout(tasks,'2026-10','2026-10-16','c',false);
 assert.deepEqual(both.deadlines,deadlines.deadlines);assert.deepEqual(both.weeks.map(w=>w.days),deadlines.weeks.map(w=>w.days));assert.equal(deadlines.weeks.flatMap(w=>w.segments).length,0);assert.equal(deadlines.weeks.flatMap(w=>w.hiddenPeriods).length,0);assert.equal(deadlines.deadlines.get('2026-09-28')?.[0].id,'past');
 assert.equal(parseDdayCalendarMode('deadlines'),'deadlines');for(const value of [undefined,null,{},'corrupt'])assert.equal(parseDdayCalendarMode(value),'periods');
});

test('summary includes today through D-7, exact month totals and host completion policy',()=>{
 const tasks=[item('past','2026-10-13'),item('today','2026-10-16'),item('four','2026-10-20'),item('seven','2026-10-23'),item('eight','2026-10-24'),item('next','2026-11-01'),item('done','2026-10-16',{completedAt:stamp})];
 assert.deepEqual(ddayCalendarSummary(tasks,'2026-10-16','2026-10'),{today:2,week:4,month:6,total:7});assert.deepEqual(ddayCalendarSummary(tasks.filter(t=>!t.completedAt),'2026-10-16','2026-10'),{today:1,week:3,month:5,total:6});
 assert.deepEqual(ddayUpcomingItems(tasks,'2026-10-16').map(t=>t.id),['done','today','four','seven','eight','next']);
 assert.equal(ddayCalendarLabel('2026-10-20','2026-10-16'),'D-4');assert.equal(ddayCalendarLabel('2026-10-13','2026-10-16'),'D+3');assert.equal(ddayCalendarLabel('2026-10-20','2026-10-17'),'D-3');
});

test('local calendar arithmetic crosses leap days, New Year and DST without shifted dates',()=>{
 for(const [date,reference,label] of [['2024-03-01','2024-02-28','D-2'],['2027-01-01','2026-12-31','D-1'],['2026-03-09','2026-03-07','D-2'],['2026-11-02','2026-10-31','D-2']])assert.equal(ddayCalendarLabel(date,reference),label);
 const layout=ddayCalendarLayout([item('leap','2024-03-01')],'2024-02','2024-02-28');assert.deepEqual(layout.weeks.at(-1)!.segments.map(s=>[s.start,s.end,s.span]),[['2024-02-28','2024-03-01',3]]);
});

test('category colors match timeline identity across input order, selection and months',()=>{
 const categories=['b','a'].map((id,i)=>({id,name:id,sortKey:String(i),createdAt:stamp,updatedAt:stamp,deletedAt:null})) as Category[],tasks=[item('one','2026-10-20',{categoryId:'a'}),item('two','2027-01-01',{categoryId:'a'}),item('three','2026-11-01',{categoryId:'b'})],colors=ddayCalendarColors(tasks,categories);
 assert.equal(colors.get('one'),colors.get('two'));assert.notEqual(colors.get('one'),colors.get('three'));assert.equal(colors.get('one'),ddayCategoryColors(categories).get('a'));assert.deepEqual(colors,ddayCalendarColors(tasks.reverse(),categories.reverse()));
});

test('14/50/100/500 deadlines stay accessible with bounded week geometry and period DOM',()=>{
 const measurements=[];
 for(const count of [14,50,100,500]){const tasks=Array.from({length:count},(_,i)=>item(`load-${String(i).padStart(4,'0')}`,'2026-10-20')),samples=[];
  for(let run=0;run<30;run++){const start=performance.now(),layout=ddayCalendarLayout(tasks,'2026-10','2026-10-16');samples.push(performance.now()-start);assert.equal(layout.deadlines.get('2026-10-20')!.length,count);assert.equal(layout.weeks.length,5);assert.equal(layout.lanes,3);assert(layout.weeks.every(w=>w.segments.length<=3));assert(layout.weeks.flatMap(w=>w.segments).length<=15);}
  samples.sort((a,b)=>a-b);measurements.push({count,medianMs:+samples[15].toFixed(3),p95Ms:+samples[28].toFixed(3)});
 }
 console.log('D-Day calendar model benchmark',JSON.stringify({node:process.version,platform:process.platform,measurements}));
 assert(measurements.at(-1)!.p95Ms<100,'500-item layout p95 must remain below 100ms on this runtime');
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
