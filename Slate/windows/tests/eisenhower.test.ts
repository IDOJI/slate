import test from 'node:test';
import assert from 'node:assert/strict';
import {availableTaggedTasks,matrixTasks,assignTaskPriority,taskPriority,tagCatalog} from '../src/eisenhowerModel';
import {knownTaskTags,taskTags} from '../src/taskTagModel';
import {formatTaskNotes,parseTaskNotes} from '../src/subtasks';
import {DEFAULT_TAGS,PRIORITY_TAGS} from '../src/priorityTags';
import type {Snapshot,Task} from '../src/types';
const stamp='2026-10-19T00:00:00.000Z';
const category={id:'inbox',name:'Research',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null};
const base:Task={id:'a',title:'Synthetic task',notes:'',categoryId:'inbox',sectionId:null,sortKey:'b',createdAt:stamp,updatedAt:stamp,deletedAt:null,scheduledDate:'2026-10-25',scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:'2026-10-30',ddayEnabled:true,completedAt:null};
const data:Snapshot={categories:[category],sections:[],tasks:[base]};
test('four priority tags exist before use but do not assign themselves or mutate the task snapshot',()=>{
 const before=structuredClone(data);assert.deepEqual(new Set(knownTaskTags([])),new Set(DEFAULT_TAGS));assert.equal(tagCatalog(data).length,4);assert(tagCatalog(data).every(t=>t.count===0));assert.deepEqual(taskTags(base),[]);assert.equal(taskPriority(base),null);assert.deepEqual(data,before);
});
test('moving between all four quadrants changes only priority tags and update time, preserving memo, checklist and task placement',()=>{
 let task={...base,notes:formatTaskNotes({memo:'Research notes\n',subtasks:[{id:'step',title:'Review sources',completed:true}],tags:['Project','急ぎ']})};
 for(const quadrant of PRIORITY_TAGS){const current={...data,tasks:[task]},before=structuredClone(current);const changes=assignTaskPriority(current,task.id,quadrant.id);assert.equal(changes.length,1);const moved=changes[0].value as Task;
  assert.equal(taskPriority(moved),quadrant.id);assert.deepEqual(parseTaskNotes(moved.notes),{memo:'Research notes\n',subtasks:[{id:'step',title:'Review sources',completed:true}],tags:['Project','急ぎ',quadrant.tag]});assert.deepEqual({...moved,notes:task.notes,updatedAt:task.updatedAt},task);assert.deepEqual(current,before);assert.deepEqual(assignTaskPriority({...data,tasks:[moved]},moved.id,quadrant.id),[]);task=moved;
 }
 const cleared=assignTaskPriority({...data,tasks:[task]},task.id,null)[0].value as Task;assert.equal(taskPriority(cleared),null);assert.deepEqual(taskTags(cleared),['Project','急ぎ']);assert.deepEqual({...cleared,notes:base.notes,updatedAt:base.updatedAt},base);
});
test('manual conflicting priority tags are made exclusive when moved while unrelated tags survive',()=>{
 const task={...base,notes:formatTaskNotes({memo:'',subtasks:[],tags:['급o중o','Review','급X중O']})};assert.equal(taskPriority(task),'urgent-important');const moved=assignTaskPriority({...data,tasks:[task]},task.id,'urgent-not-important')[0].value as Task;assert.deepEqual(taskTags(moved),['Review','급O중X']);
});
test('matrix excludes completed, deleted, orphaned and internal records; catalog counts completed live tasks once',()=>{
 const tagged={...base,notes:formatTaskNotes({memo:'',subtasks:[],tags:['Review','급O중O']})};
 const mixed:Snapshot={categories:[category,{...category,id:'gone',deletedAt:stamp},{...category,id:'slate_routines_v1'},{...category,id:'slate_project_history_v1'}],sections:[{...category,id:'section',categoryId:'inbox',deletedAt:stamp}],tasks:[tagged,{...tagged,id:'done',completedAt:stamp},{...tagged,id:'deleted',deletedAt:stamp},{...tagged,id:'missing',categoryId:'unknown'},{...tagged,id:'parentgone',categoryId:'gone'},{...tagged,id:'sectiongone',sectionId:'section'},{...tagged,id:'routine',categoryId:'slate_routines_v1'}]};
 assert.deepEqual(availableTaggedTasks(mixed).map(t=>t.id),['a','done']);assert.deepEqual(matrixTasks(mixed).map(t=>t.id),['a']);assert.equal(tagCatalog(mixed).find(t=>t.name==='Review')?.count,2);assert.equal(tagCatalog(mixed).find(t=>t.name==='급O중O')?.count,2);
 for(const id of ['done','deleted','missing','parentgone','sectiongone','routine','nonexistent'])assert.deepEqual(assignTaskPriority(mixed,id,'urgent-important'),[]);
});
test('classification plans use the latest task state rather than a stale drag snapshot',()=>{
 const latest={...base,title:'Updated elsewhere',notes:formatTaskNotes({memo:'Latest memo',subtasks:[],tags:['Latest']})};const moved=assignTaskPriority({...data,tasks:[latest]},base.id,'not-urgent-important')[0].value as Task;assert.equal(moved.title,latest.title);assert.equal(parseTaskNotes(moved.notes).memo,'Latest memo');assert.deepEqual(taskTags(moved),['Latest','급X중O']);
});
