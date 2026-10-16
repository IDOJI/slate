import assert from 'node:assert/strict';
import test from 'node:test';
import {addDays} from '../src/domain';
import {ddayRangeEnd,parseDdayRange,parseDdayRangeTabs,parseDdayRangeNames,sortDdayRangeTabs,tasksInDdayRange,type DdayRange,type DdayRangeTab} from '../src/ddayRange';
import {timelineScale} from '../src/ddayTimeline';
import type {Task} from '../src/types';
const today='2026-10-13';
const tasks=[-100,0,14,22,30,31,1000].map(days=>({id:String(days),deadlineDate:addDays(today,days)}) as Task);
test('30-day window includes today/last day and excludes past/long-distance references without changing data',()=>{
 const before=structuredClone(tasks),range:DdayRange={mode:'30',until:today};
 assert.deepEqual(tasksInDdayRange(tasks,range,today).map(t=>t.id),['0','14','22','30']);assert.deepEqual(tasks,before);
 assert.deepEqual(tasksInDdayRange(tasks,{...range,mode:'all'},today),tasks);
});
test('1000-day outlier is removed from both rows and the common linear scale',()=>{
 const filtered=tasksInDdayRange(tasks,{mode:'30',until:today},today),scale=timelineScale(filtered,today);
 assert.equal(scale.min,0);assert.equal(scale.max,30);assert(scale.position(14)-scale.zero>40);
 assert(Math.abs((scale.position(30)-scale.zero)/(scale.position(14)-scale.zero)-30/14)<.0001);
});
test('presets roll forward with today; custom dates stay fixed and are inclusive',()=>{
 assert.equal(ddayRangeEnd({mode:'90',until:today},today),addDays(today,90));
 assert.equal(ddayRangeEnd({mode:'365',until:today},today),addDays(today,365));
 const custom:DdayRange={mode:'custom',until:addDays(today,22)};
 assert.deepEqual(tasksInDdayRange(tasks,custom,today).map(t=>t.id),['0','14','22']);
 assert.equal(ddayRangeEnd(custom,addDays(today,5)),custom.until);
 assert.deepEqual(tasksInDdayRange(tasks,{mode:'custom',until:today},today).map(t=>t.id),['0']);
});
test('saved choices restore safely and malformed preferences fall back to All',()=>{
 for(const mode of ['all','30','90','365','custom'] as const){const value={mode,until:addDays(today,22)};assert.deepEqual(parseDdayRange(JSON.stringify(value),today),value);}
 for(const raw of [null,'broken','{}','{"mode":"bad"}','{"mode":"custom","until":"2026-02-30"}'])assert.equal(parseDdayRange(raw,today).mode,'all');
 assert.equal(timelineScale([],today).max,7);
});
test('saved rolling tabs advance with today while fixed-date tabs retain the cutoff',()=>{
 const tabs=[{id:'rolling',name:'두 달',range:{mode:'days',days:60,until:today}},{id:'fixed',name:'이번 달',range:{mode:'custom',until:'2026-10-31'}}];
 const restored=parseDdayRangeTabs(JSON.stringify(tabs),today);
 assert.equal(restored.length,2);assert.equal(restored[0].range.tabId,'rolling');
 assert.equal(ddayRangeEnd(restored[0].range,today),addDays(today,60));assert.equal(ddayRangeEnd(restored[0].range,addDays(today,1)),addDays(today,61));
 assert.equal(ddayRangeEnd(restored[1].range,addDays(today,1)),'2026-10-31');
 assert.deepEqual(parseDdayRange(JSON.stringify(restored[0].range),today),restored[0].range);
 assert.deepEqual(tasksInDdayRange(tasks,restored[0].range,today).map(t=>t.id),['0','14','22','30','31']);
});
test('custom tab recovery rejects invalid days, dates, duplicate IDs and reserved IDs',()=>{
 const tab=(id:string,range:unknown)=>({id,name:'Saved',range});
 const restored=parseDdayRangeTabs(JSON.stringify([tab('valid',{mode:'days',days:45}),tab('valid',{mode:'days',days:90}),tab('all',{mode:'days',days:30}),tab('negative',{mode:'days',days:-1}),tab('decimal',{mode:'days',days:1.5}),tab('huge',{mode:'days',days:36501}),tab('date',{mode:'custom',until:'2026-02-30'})]),today);
 assert.deepEqual(restored.map(t=>t.id),['valid']);
 for(const raw of [null,'broken','{}'])assert.deepEqual(parseDdayRangeTabs(raw,today),[]);
 assert.equal(parseDdayRange('{"mode":"days","days":0}',today).mode,'all');
});

test('range tabs sort by cutoff, keep All first and preserve equal-duration order without changing saved data',()=>{
 const tab=(id:string,range:DdayRange):DdayRangeTab=>({id,name:id,range});
 const tabs=[tab('90',{mode:'90',until:today}),tab('all',{mode:'all',until:today}),tab('30',{mode:'30',until:today}),tab('ten',{mode:'days',days:10,until:today,tabId:'ten'}),tab('fixed',{mode:'custom',until:addDays(today,20),tabId:'fixed'}),tab('thirty',{mode:'days',days:30,until:today,tabId:'thirty'})],before=structuredClone(tabs);
 assert.deepEqual(sortDdayRangeTabs(tabs,today).map(t=>t.id),['all','ten','fixed','30','thirty','90']);assert.deepEqual(tabs,before);
 assert.deepEqual(sortDdayRangeTabs(tabs,addDays(today,15)).map(t=>t.id),['all','fixed','ten','30','thirty','90']);
});

test('tab name preferences recover both built-in and custom labels safely and do not alter period identity',()=>{
 const names=parseDdayRangeNames('{"30":"  한 달 계획  ","saved":"열흘 집중","empty":"  ","bad":123,"__proto__":"no","constructor":"no"}');
 assert.deepEqual(names,{'30':'한 달 계획',saved:'열흘 집중'});assert.equal(Object.getPrototypeOf(names),Object.prototype);
 for(const raw of [null,'broken','[]','{}','42'])assert.deepEqual(parseDdayRangeNames(raw),{});
 assert.equal(parseDdayRangeNames(JSON.stringify({all:'x'.repeat(40)})).all.length,32);
});

test('adaptive axes fit visible near, far, past and today-only references with unique date ticks',()=>{
 const near=[{deadlineDate:addDays(today,6)}] as Task[],before=structuredClone(near);
 const six=timelineScale(near,today);assert.equal(six.min,0);assert.equal(six.max,6);assert.equal(six.position(6)-six.zero,88);assert.deepEqual(near,before);
 const far=timelineScale([{deadlineDate:addDays(today,30)},{deadlineDate:addDays(today,90)}] as Task[],today);assert.equal(far.max,90);assert(Math.abs((far.position(90)-far.zero)/(far.position(30)-far.zero)-3)<1e-10);
 const past=timelineScale([{deadlineDate:addDays(today,-4)}] as Task[],today);assert.equal(past.min,-4);assert.equal(past.max,0);assert.equal(past.zero-past.position(-4),88);
 for(const days of [0,1,2]){const scale=timelineScale([{deadlineDate:addDays(today,days)}] as Task[],today);assert.equal(scale.max,Math.max(1,days));assert.equal(new Set(scale.ticks.map(t=>t.days)).size,scale.ticks.length);assert(scale.ticks.every(t=>Number.isFinite(t.position)));}
 assert.equal(timelineScale([],today).max,7);
});

test('D-Day period includes all past and today dates only, stays dynamic across midnight and restores its mode',()=>{
 const range:DdayRange={mode:'due',until:today},source=[...tasks,{id:'no-date',deadlineDate:null} as Task],before=structuredClone(source);
 assert.deepEqual(tasksInDdayRange(source,range,today).map(t=>t.id),['-100','0']);
 assert.equal(ddayRangeEnd(range,today),today);assert.equal(ddayRangeEnd(range,addDays(today,14)),addDays(today,14));
 assert.deepEqual(tasksInDdayRange(source,range,addDays(today,14)).map(t=>t.id),['-100','0','14']);
 assert.deepEqual(parseDdayRange(JSON.stringify(range),today),range);assert.deepEqual(source,before);
 const invalid=parseDdayRangeTabs(JSON.stringify([{id:'due',name:'Collision',range:{mode:'days',days:5}}]),today);assert.deepEqual(invalid,[]);
});

test('D-Day tab follows All; overdue bars extend left from today zero on one proportional scale',()=>{
 const ranges:DdayRangeTab[]=[{id:'30',name:'Month',range:{mode:'30',until:today}},{id:'due',name:'D-Day',range:{mode:'due',until:today}},{id:'all',name:'All',range:{mode:'all',until:today}}];
 assert.deepEqual(sortDdayRangeTabs(ranges,today).map(t=>t.id),['all','due','30']);
 const past=[-10,-3,0].map(days=>({deadlineDate:addDays(today,days)}) as Task),scale=timelineScale(past,today);
 assert.equal(scale.min,-10);assert.equal(scale.max,0);assert.equal(scale.position(0),scale.zero);assert(scale.position(-10)<scale.position(-3)&&scale.position(-3)<scale.zero);
 assert(Math.abs((scale.zero-scale.position(-10))/(scale.zero-scale.position(-3))-10/3)<1e-10);
});
