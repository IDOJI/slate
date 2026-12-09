import assert from 'node:assert/strict';
import test from 'node:test';
import {timeBlockProjectKey,timeBlockProjectMatches,withoutCategoryDirectives} from '../src/timeBlockClassificationModel';
import {prepareQuickTask,prepareTimeBlockWithGroup} from '../src/quickTask';
import {parseQuickInput} from '../src/quickInput';
import type {Snapshot,Section} from '../src/types';
const today='2026-10-14',data:Snapshot={categories:['inbox','work','personal'].map((id,i)=>({id,name:id,sortKey:String(i),createdAt:today,updatedAt:today,deletedAt:null})),sections:[{id:'section',categoryId:'work',name:'Study',sortKey:'0',createdAt:today,updatedAt:today,deletedAt:null}],tasks:[]};
test('picker changes strip category directives while preserving dates, D-Day and literal title markers',()=>{
 for(const text of ['Study ##personal @오늘 $30','Study ##"new category" @오늘 $30','Study \\#literal ##personal @오늘 $30']){
  const value=withoutCategoryDirectives(text,data.categories,today),parsed=parseQuickInput(value,data.categories,today);
  assert.equal(parsed.categoryId,null);assert.equal(parsed.newCategoryName,null);assert.equal(parsed.scheduledDate,today);assert.equal(parsed.deadlineDate,'2026-11-13');
  assert.equal(value.includes('\\#literal'),text.includes('\\#literal'));
 }
 const untouched='Study  carefully @오늘';assert.equal(withoutCategoryDirectives(untouched,data.categories,today),untouched);
});
test('selected category/section and 30-minute block survive atomic task creation',()=>{
 const before=structuredClone(data),text=withoutCategoryDirectives('Study ##personal @오늘 $30',data.categories,today);
 const result=prepareQuickTask(data,{categoryId:'work',sectionId:'section',scheduledDate:today,scheduledStartMinute:540,scheduledEndMinute:570},text,today);
 assert.equal(result.task.categoryId,'work');assert.equal(result.task.sectionId,'section');assert.equal(result.task.title,'Study');assert.equal(result.task.scheduledStartMinute,540);assert.equal(result.task.scheduledEndMinute,570);assert.equal(result.task.deadlineDate,'2026-11-13');assert.deepEqual(data,before);
});

test('a new group and timed task are planned together in parent-first order without modifying input',()=>{
 const before=structuredClone(data),result=prepareTimeBlockWithGroup(data,{categoryId:'work',sectionId:null,scheduledDate:today,scheduledStartMinute:540,scheduledEndMinute:570},'Review #tag','Finance',today),group=result.changes.find(c=>c.entity==='sections')?.value as Section|undefined;
 assert(group);assert.equal(group.name,'Finance');assert.equal(result.task.sectionId,group.id);assert.equal(result.task.categoryId,'work');assert.deepEqual(result.changes.map(c=>c.entity),['sections','tasks']);assert.deepEqual(data,before);
});
test('a concurrently created normalized group is reused and a deleted name stays reserved',()=>{
 const result=prepareTimeBlockWithGroup(data,{categoryId:'work',sectionId:null},'Review','ＳＴＵＤＹ',today);assert.equal(result.task.sectionId,'section');assert(!result.changes.some(c=>c.entity==='sections'));
 assert.throws(()=>prepareTimeBlockWithGroup({...data,sections:data.sections.map(x=>({...x,deletedAt:today}))},{categoryId:'work',sectionId:null},'Review','Study',today));
});
test('a new project and its new group are created before the task and invalid titles have no side effects',()=>{
 const before=structuredClone(data),result=prepareTimeBlockWithGroup(data,{categoryId:'inbox',sectionId:null},'Review ##NewProject','New Group',today);assert.deepEqual(result.changes.map(c=>c.entity),['categories','sections','tasks']);const group=result.changes[1].value as Section;assert.equal(group.categoryId,result.task.categoryId);assert.equal(result.task.sectionId,group.id);assert.throws(()=>prepareTimeBlockWithGroup(data,{categoryId:'work',sectionId:null},'#tag','New Group',today));assert.deepEqual(data,before);
});

test('a new-project preview remains bound to the same project if sync creates it before submission',()=>{
 const key=timeBlockProjectKey('Task ##Fresh','inbox',data.categories,today),categories=[...data.categories,{id:'fresh',name:'Fresh',sortKey:'9',createdAt:today,updatedAt:today,deletedAt:null}];
 assert.equal(key,'new:fresh');assert(timeBlockProjectMatches(key,'Task ##Fresh','inbox',categories,today));assert(!timeBlockProjectMatches(key,'Task ##work','inbox',categories,today));
});
