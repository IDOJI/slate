import assert from 'node:assert/strict';
import test from 'node:test';
import {addDays} from '../src/domain';
import {ddayRangeEnd,parseDdayRange,tasksInDdayRange,type DdayRange} from '../src/ddayRange';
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
