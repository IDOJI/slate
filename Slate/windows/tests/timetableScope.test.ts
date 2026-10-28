import assert from 'node:assert/strict';
import test from 'node:test';
import {readTimetableScope,scopedTimetableTasks,timetableScopeKey} from '../src/timetableScope';
import type {Category,Task} from '../src/types';

const categories=[['w','업무_분석'],['p','개인_운동'],['en','Work / Review'],['pe','PERSONAL Study'],['other','PhD'],['tricky','업무외']].map(([id,name])=>({id,name,sortKey:'',createdAt:'',updatedAt:'',deletedAt:null} as Category));
const tasks=['w','p','en','pe','other','tricky','inbox','missing'].map(categoryId=>({id:categoryId,categoryId} as Task));
test('work and personal filters use explicit project families and exclude unknown or misleading names',()=>{
 assert.deepEqual(scopedTimetableTasks(tasks,categories,'work').map(t=>t.id),['w','en']);
 assert.deepEqual(scopedTimetableTasks(tasks,categories,'personal').map(t=>t.id),['p','pe']);
 assert.deepEqual(scopedTimetableTasks(tasks,categories,'all'),tasks);
});
test('renaming or deleting a project immediately changes visibility without changing tasks',()=>{
 const renamed=categories.map(category=>category.id==='p'?{...category,name:'업무_운동'}:category);
 assert.deepEqual(scopedTimetableTasks(tasks,renamed,'work').map(t=>t.id),['w','p','en']);
 assert(!scopedTimetableTasks(tasks,renamed.map(c=>c.id==='p'?{...c,deletedAt:'x'}:c),'work').some(t=>t.id==='p'));
 assert.equal(tasks[1].categoryId,'p');
});
test('saved view is local, validated and safely defaults for missing or blocked storage',()=>{
 assert.equal(readTimetableScope({getItem:key=>key===timetableScopeKey?'work':null}),'work');
 assert.equal(readTimetableScope({getItem:()=> 'personal'}),'personal');
 assert.equal(readTimetableScope({getItem:()=> 'invalid'}),'all');
 assert.equal(readTimetableScope({getItem:()=>{throw Error('blocked');}}),'all');
});
