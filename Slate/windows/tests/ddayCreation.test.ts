import assert from 'node:assert/strict';
import test from 'node:test';
import {ddayCreationContext,ddayCreationError,ddayTitleWithoutCategory} from '../src/ddayCreation';
import {prepareQuickTask} from '../src/quickTask';
import type {Category,Snapshot} from '../src/types';
const today='2026-10-09',stamp=today+'T00:00:00.000Z',category=(id:string,deletedAt:string|null=null):Category=>({id,name:id,deletedAt,sortKey:id,createdAt:stamp,updatedAt:stamp});
const categories=[category('inbox'),category('work'),category('removed',stamp)];
test('each category tab owns D-Day creation without inheriting selected tasks/sections/time',()=>{
 const before=structuredClone(categories);assert.deepEqual(ddayCreationContext(categories,'work',today),{categoryId:'work',sectionId:null,afterId:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:today,ddayEnabled:true});assert.deepEqual(categories,before);
});
test('all, missing and deleted groups safely default to Inbox',()=>{for(const group of ['all','removed','missing'])assert.equal(ddayCreationContext(categories,group,today).categoryId,'inbox');});
test('creating one D-Day uses the existing atomic task mutation and preserves old data',()=>{
 const data:Snapshot={categories,sections:[],tasks:[]},before=structuredClone(data),context={...ddayCreationContext(categories,'work',today),deadlineDate:'2027-01-12'};
 const result=prepareQuickTask(data,context,'Reference milestone',today);assert.equal(result.changes.length,1);assert.equal(result.task.ddayEnabled,true);assert.equal(result.task.categoryId,'work');assert.equal(result.task.deadlineDate,'2027-01-12');assert.equal(result.task.sectionId,null);assert.equal(result.task.scheduledDate,null);assert.equal(result.task.scheduledStartMinute,null);assert.deepEqual(data,before);
});
test('reference date validation accepts past dates, leap days and year boundaries',()=>{for(const date of ['2024-02-29','2026-01-01','2027-12-31'])assert.equal(ddayCreationError('Milestone',date,categories,today),'');});
test('missing, malformed and normalized-overflow reference dates cannot save',()=>{for(const date of ['','2026-02-29','2026-04-31','2026-13-01','0999-01-01','2026-1-1'])assert.notEqual(ddayCreationError('Milestone',date,categories,today),'');});
test('quick title metadata remains validated and can explicitly select category/date',()=>{
 assert.equal(ddayCreationError('Milestone $30','',categories,today),'');assert.notEqual(ddayCreationError('Milestone $20260230',today,categories,today),'');
 const result=prepareQuickTask({categories,sections:[],tasks:[]},ddayCreationContext(categories,'work',today),'Milestone ##inbox $30',today);assert.equal(result.task.categoryId,'inbox');assert.equal(result.task.deadlineDate,'2026-11-08');assert.equal(result.task.ddayEnabled,true);
});
test('empty and oversized clean titles do not become valid D-Day entries',()=>{assert.equal(ddayCreationError(' ',today,categories,today),'');assert.notEqual(ddayCreationError('x'.repeat(501),today,categories,today),'');});
test('choosing a project clears a title category directive without changing tags, dates or literal escaped markers',()=>{
 const title=ddayTitleWithoutCategory('Milestone ##inbox #work $30 \\##literal',categories,today);
 assert(!title.includes('##inbox'));assert(title.includes('#work'));assert(title.includes('$30'));assert(title.includes('\\##literal'));
 const result=prepareQuickTask({categories,sections:[],tasks:[]},ddayCreationContext(categories,'work',today),title,today);
 assert.equal(result.task.categoryId,'work');assert.equal(result.task.deadlineDate,'2026-11-08');assert(result.task.title.includes('##literal'));assert(result.task.notes.includes('work'));
});
test('the selected project must still be active when creating, while explicit directives can choose another project',()=>{
 assert.equal(ddayCreationError('Milestone',today,categories,today,'work'),'');
 assert.notEqual(ddayCreationError('Milestone',today,categories,today,'removed'),'');
 assert.notEqual(ddayCreationError('Milestone',today,categories,today,'missing'),'');
 assert.equal(ddayCreationError('Milestone ##inbox',today,categories,today,'missing'),'');
});
