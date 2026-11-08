import assert from 'node:assert/strict';
import test from 'node:test';
import {readTimetableScope,scopedTimetableTasks,timetableCreationCategory,timetableScopeKey} from '../src/timetableScope';
import type {Category,Task} from '../src/types';

const categories=[['w','업무_분석'],['p','개인_운동'],['en','Work / Review'],['pe','PERSONAL Study'],['other','PhD'],['tricky','업무외'],['inbox','Inbox']].map(([id,name])=>({id,name,sortKey:'',createdAt:'',updatedAt:'',deletedAt:null} as Category));
const tasks=['w','p','en','pe','other','tricky','inbox','missing'].map(categoryId=>({id:categoryId,categoryId} as Task));
test('work and non-work filters partition existing projects while excluding missing parents',()=>{
 assert.deepEqual(scopedTimetableTasks(tasks,categories,'work').map(t=>t.id),['w','en']);
 assert.deepEqual(scopedTimetableTasks(tasks,categories,'personal').map(t=>t.id),['p','pe','other','tricky','inbox']);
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
test('new timed blocks default to a visible active project in the selected scope',()=>{
 assert.equal(timetableCreationCategory(categories,'all'),'inbox');
 assert.equal(timetableCreationCategory(categories,'work'),'w');
 assert.equal(timetableCreationCategory(categories,'personal'),'p');
 assert.equal(timetableCreationCategory(categories.map(c=>c.id==='w'?{...c,deletedAt:'x'}:c),'work'),'en');
 assert.equal(timetableCreationCategory(categories.filter(c=>!['p','pe'].includes(c.id)),'personal'),'inbox');
});
