import assert from 'node:assert/strict';
import test from 'node:test';
import {withoutCategoryDirectives} from '../src/timeBlockClassificationModel';
import {prepareQuickTask} from '../src/quickTask';
import {parseQuickInput} from '../src/quickInput';
import type {Snapshot} from '../src/types';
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
