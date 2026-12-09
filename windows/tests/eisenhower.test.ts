import test from 'node:test';
import assert from 'node:assert/strict';
import {availableTaggedTasks,matrixTasks,assignTaskPriority,taskPriority,tagCatalog,taskPriorityValue,setTaskPriority,PriorityChangeError} from '../src/eisenhowerModel';
import {priorityFor,quadrantOf} from '../src/priorityValue';
import {knownTaskTags,taskTags} from '../src/taskTagModel';
import {formatTaskNotes,parseTaskNotes} from '../src/subtasks';
import {DEFAULT_TAGS,PRIORITY_TAGS} from '../src/priorityTags';
import type {Snapshot,Task} from '../src/types';
const stamp='2026-10-19T00:00:00.000Z';
const category={id:'inbox',name:'Research',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null};
const base:Task={id:'a',title:'Synthetic task',notes:'',categoryId:'inbox',sectionId:null,sortKey:'b',createdAt:stamp,updatedAt:stamp,deletedAt:null,scheduledDate:'2026-10-25',scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:'2026-10-30',ddayEnabled:true,completedAt:null};
const data:Snapshot={categories:[category],sections:[],tasks:[base]};
test('priority is independent of ordinary tags and opening a fresh catalog does not write defaults',()=>{
 const before=structuredClone(data);assert.deepEqual(knownTaskTags([]),DEFAULT_TAGS);assert.deepEqual(DEFAULT_TAGS,[]);assert.equal(tagCatalog(data).length,0);assert.deepEqual(taskTags(base),[]);assert.equal(taskPriority(base),null);assert.deepEqual(data,before);
});
test('moving between all four quadrants changes only priority flags and update time, preserving memo, checklist and task placement',()=>{
 let task={...base,notes:formatTaskNotes({memo:'Research notes\n',subtasks:[{id:'step',title:'Review sources',completed:true}],tags:['Project','急ぎ']})};
 for(const quadrant of PRIORITY_TAGS){const current={...data,tasks:[task]},before=structuredClone(current);const changes=assignTaskPriority(current,task.id,quadrant.id);assert.equal(changes.length,1);const moved=changes[0].value as Task;
  assert.equal(taskPriority(moved),quadrant.id);assert.deepEqual(parseTaskNotes(moved.notes),{memo:'Research notes\n',subtasks:[{id:'step',title:'Review sources',completed:true}],tags:['Project','急ぎ'],priority:{important:quadrant.important,urgent:quadrant.urgent}});assert.deepEqual({...moved,notes:task.notes,updatedAt:task.updatedAt},task);assert.deepEqual(current,before);assert.deepEqual(assignTaskPriority({...data,tasks:[moved]},moved.id,quadrant.id),[]);task=moved;
 }
 const cleared=assignTaskPriority({...data,tasks:[task]},task.id,null)[0].value as Task;assert.equal(taskPriority(cleared),null);assert.deepEqual(taskTags(cleared),['Project','急ぎ']);assert.deepEqual({...cleared,notes:base.notes,updatedAt:base.updatedAt},base);
});
test('legacy conflicting priority tags convert to independent flags only on a classification write',()=>{
 const task={...base,notes:formatTaskNotes({memo:'',subtasks:[],tags:['급o중o','Review','급X중O']})},raw=task.notes;assert.equal(taskPriority(task),'urgent-important');assert.equal(task.notes,raw);const moved=assignTaskPriority({...data,tasks:[task]},task.id,'urgent-not-important')[0].value as Task;assert.deepEqual(taskTags(moved),['Review']);assert.deepEqual(taskPriorityValue(moved),{important:false,urgent:true});
});
test('matrix excludes completed, deleted, orphaned and internal records; catalog counts completed live tasks once',()=>{
 const tagged={...base,notes:formatTaskNotes({memo:'',subtasks:[],tags:['Review','급O중O']})};
 const mixed:Snapshot={categories:[category,{...category,id:'gone',deletedAt:stamp},{...category,id:'slate_routines_v1'},{...category,id:'slate_project_history_v1'}],sections:[{...category,id:'section',categoryId:'inbox',deletedAt:stamp}],tasks:[tagged,{...tagged,id:'done',completedAt:stamp},{...tagged,id:'deleted',deletedAt:stamp},{...tagged,id:'missing',categoryId:'unknown'},{...tagged,id:'parentgone',categoryId:'gone'},{...tagged,id:'sectiongone',sectionId:'section'},{...tagged,id:'routine',categoryId:'slate_routines_v1'}]};
 assert.deepEqual(availableTaggedTasks(mixed).map(t=>t.id),['a','done']);assert.deepEqual(matrixTasks(mixed).map(t=>t.id),['a']);assert.equal(tagCatalog(mixed).find(t=>t.name==='Review')?.count,2);assert.equal(tagCatalog(mixed).find(t=>t.name==='급O중O')?.count,2);
 for(const id of ['done','deleted','missing','parentgone','sectiongone','routine','nonexistent'])assert.deepEqual(assignTaskPriority(mixed,id,'urgent-important'),[]);
});
test('classification plans use the latest task state rather than a stale drag snapshot',()=>{
 const latest={...base,title:'Updated elsewhere',notes:formatTaskNotes({memo:'Latest memo',subtasks:[],tags:['Latest']})};const moved=assignTaskPriority({...data,tasks:[latest]},base.id,'not-urgent-important')[0].value as Task;assert.equal(moved.title,latest.title);assert.equal(parseTaskNotes(moved.notes).memo,'Latest memo');assert.deepEqual(taskTags(moved),['Latest']);
});
test('false/false is quadrant four; either null flag remains unclassified; deadline does not assign urgency',()=>{
 for(const important of [true,false,null])for(const urgent of [true,false,null]){const task={...base,deadlineDate:'2000-01-01',notes:formatTaskNotes({memo:'',subtasks:[],priority:{important,urgent}})};assert.equal(taskPriority(task)===null,important===null||urgent===null);assert.equal(quadrantOf({important,urgent}),important===null||urgent===null?null:important?(urgent?1:2):(urgent?3:4));}
 for(const quadrant of [1,2,3,4] as const)assert.equal(quadrantOf(priorityFor(quadrant)),quadrant);
 assert.equal(taskPriority({...base,notes:formatTaskNotes({memo:'',subtasks:[],priority:{important:false,urgent:false}})}),'not-urgent-not-important');
});
test('explicit flags override legacy tags, including intentional classification reset',()=>{
 const task={...base,notes:formatTaskNotes({memo:'',subtasks:[],tags:['급O중O'],priority:{important:null,urgent:null}})};assert.equal(taskPriority(task),null);
 assert.throws(()=>setTaskPriority(data,base.id,{important:'false',urgent:null} as never),PriorityChangeError);
 assert.throws(()=>setTaskPriority(data,base.id,{important:true,urgent:false},{expected:{important:false,urgent:false}}),/PRIORITY_CONFLICT/);
});
test('matrix uses deadline then creation timestamp then ID, independent of list ordering',()=>{
 const rows=[{...base,id:'z',deadlineDate:null,sortKey:'a'},{...base,id:'b',deadlineDate:'2026-10-21',createdAt:'2026-01-01'},{...base,id:'a',deadlineDate:'2026-10-21',createdAt:'2026-01-01'},{...base,id:'c',deadlineDate:'2026-10-21',createdAt:'2026-02-01'},{...base,id:'d',deadlineDate:'2026-10-22'}];assert.deepEqual(matrixTasks({...data,tasks:rows}).map(task=>task.id),['a','b','c','d','z']);
});
test('priority envelope survives checklist, memo and tag edits, malformed and future metadata remains lossless text',()=>{
 const value={memo:'Reference notes',subtasks:[{id:'step',title:'Read',completed:false}],tags:['Research'],priority:{important:false,urgent:null}};assert.deepEqual(parseTaskNotes(formatTaskNotes(value)),value);
 const changed=formatTaskNotes({...parseTaskNotes(formatTaskNotes(value)),memo:'Revised',subtasks:[]});assert.deepEqual(parseTaskNotes(changed).priority,value.priority);
 for(const payload of ['invalid','{}','{"important":false,"urgent":0}','{"important":false,"urgent":null,"future":true}']){const raw='memo\n\n<!-- slate-priority:v1 -->\n'+payload;assert.equal(formatTaskNotes(parseTaskNotes(raw)),raw);}
 // An older Slate client edits only its known checklist suffix and keeps new metadata as memo.
 const raw=formatTaskNotes(value),marker='\n\n<!-- slate-subtasks:v1 -->\n',legacy=raw.slice(0,raw.lastIndexOf(marker))+marker+JSON.stringify([{id:'step',title:'Older client edit',completed:true}]);assert.deepEqual(parseTaskNotes(legacy).priority,value.priority);assert.equal(parseTaskNotes(legacy).subtasks[0].title,'Older client edit');
});
