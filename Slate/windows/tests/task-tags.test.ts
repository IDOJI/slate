import test from 'node:test';
import assert from 'node:assert/strict';
import {parseQuickInput,quickInputTokenAtCaret} from '../src/quickInput';
import {prepareQuickTask,prepareQuickTaskEdit} from '../src/quickTask';
import {parseTaskNotes,formatTaskNotes} from '../src/subtasks';
import {tagName,uniqueTags} from '../src/tagNames';
import {matchesTagQuery,taskTags} from '../src/taskTagModel';
import {visibleTasks} from '../src/domain';
import {insertChecklistItem,moveChecklistItem} from '../src/checklistEditing';
import {isTodayTimeTableShortcut} from '../src/timetableShortcut';
import type {Snapshot,Task} from '../src/types';
const stamp='2026-10-19T00:00:00.000Z',today='2026-10-19';
const category={id:'inbox',name:'연구',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null};
const data:Snapshot={categories:[category],sections:[],tasks:[]};
test('multiple hashtags become tags, including a name shared with a category; category/date directives stay independent',()=>{
 const p=parseQuickInput('분석 준비 #연구 #Review #review #日本語 #中文 @오늘 $7',[category],today);
 assert.equal(p.title,'분석 준비');assert.deepEqual(p.tags,['연구','Review','日本語','中文']);assert.equal(p.categoryId,null);assert.equal(p.newCategoryName,null);assert.equal(p.scheduledDate,today);assert.equal(p.deadlineDate,'2026-10-26');assert.deepEqual(p.errors,[]);
 const q=parseQuickInput('분석 ##연구 #실험',[category],today);assert.equal(q.categoryId,'inbox');assert.deepEqual(q.tags,['실험']);assert.equal(q.title,'분석');
 assert.deepEqual(quickInputTokenAtCaret('분석 #실험',6),{start:3,end:6,prefix:'#',query:'실험'});
});
test('tag identity handles Unicode and rejects malformed or oversized names while literal markers remain literal',()=>{
 assert.deepEqual(uniqueTags(['Review','review','연구','연구','日本語','中文']),['Review','연구','日本語','中文']);
 for(const v of ['','two words','a/b','a'.repeat(65),'#','<script>'])assert.equal(tagName(v),null,v);
 assert.equal(tagName('a'.repeat(64)), 'a'.repeat(64));
 const escaped=parseQuickInput(String.raw`C# a@example.com repo#issue \#문자`,[category],today);assert.equal(escaped.title,'C# a@example.com repo#issue #문자');assert.deepEqual(escaped.tags,[]);
 const invalid=parseQuickInput('연구 #bad/tag',[category],today);assert(invalid.errors.length);assert.equal(invalid.title,'연구 #bad/tag');
});
test('creation stores tags in existing notes without creating categories or changing schedule, section or time context',()=>{
 const before=structuredClone(data),result=prepareQuickTask(data,{categoryId:'inbox',sectionId:null,scheduledDate:today,scheduledStartMinute:1080,scheduledEndMinute:1110},'원고 #연구 #검토',today);
 assert.equal(result.task.title,'원고');assert.deepEqual(taskTags(result.task),['연구','검토']);assert.equal(result.changes.length,1);assert.equal(result.task.scheduledStartMinute,1080);assert.equal(result.task.scheduledEndMinute,1110);assert.deepEqual(data,before);
 assert.throws(()=>prepareQuickTask(data,{categoryId:'inbox',sectionId:null},'#연구',today),/제목/);
});
test('adding tags during inline editing preserves current memo, checklist, placement, completion and task identity',()=>{
 const created=prepareQuickTask(data,{categoryId:'inbox',sectionId:null,scheduledDate:today,scheduledStartMinute:540,scheduledEndMinute:570},'작업 #연구',today).task;
 const notes={memo:'Original memo\n',subtasks:[{id:'a',title:'One',completed:true}],tags:['연구']};
 const task={...created,notes:formatTaskNotes(notes),completedAt:stamp};
 const result=prepareQuickTaskEdit({...data,tasks:[task]},task.id,'수정 #검토 #연구',today).task;
 assert.deepEqual(parseTaskNotes(result.notes),{...notes,tags:['연구','검토']});assert.deepEqual({...result,title:task.title,notes:task.notes,updatedAt:task.updatedAt},task);
 const plain=prepareQuickTaskEdit({...data,tasks:[result]},task.id,'제목만 변경',today).task;assert.equal(plain.notes,result.notes);
});
test('tagged notes round trip and checklist/memo edits keep tags; malformed suffixes remain ordinary text',()=>{
 const notes={memo:'Old memo',subtasks:[{id:'a',title:'One',completed:false}],tags:['연구','Review']};
 assert.deepEqual(parseTaskNotes(formatTaskNotes(notes)),notes);
 const inserted=insertChecklistItem(notes,'Two',1,'b')!;assert.deepEqual(parseTaskNotes(formatTaskNotes(inserted)).tags,notes.tags);
 assert.deepEqual(moveChecklistItem(inserted,'b',-1)?.tags,notes.tags);
 assert.deepEqual(parseTaskNotes(formatTaskNotes({...notes,memo:'Changed',tags:[]})),{memo:'Changed',subtasks:notes.subtasks});
 for(const suffix of ['invalid','[1]','["bad tag"]','["A","a"]']){const raw='memo\n\n<!-- slate-tags:v1 -->\n'+suffix;assert.equal(formatTaskNotes(parseTaskNotes(raw)),raw);}
 // An old client treats the new suffix as memo text and preserves it on checklist edits.
 const encoded=formatTaskNotes(notes),marker='\n\n<!-- slate-subtasks:v1 -->\n',at=encoded.lastIndexOf(marker);const legacyMemo=encoded.slice(0,at);const legacy=legacyMemo+marker+JSON.stringify([{id:'a',title:'Legacy edit',completed:true}]);assert.deepEqual(parseTaskNotes(legacy).tags,notes.tags);
});
test('tag search is exact, case insensitive and AND-combined, without matching an unrelated memo or category name',()=>{
 const make=(id:string,tags:string[],memo=''):Task=>({...prepareQuickTask(data,{categoryId:'inbox',sectionId:null},id,today).task,id,notes:formatTaskNotes({memo,subtasks:[],tags})});
 const a=make('a',['Review','연구']),b=make('b',['연구실'],'#연구'),c=make('c',[],'Review');
 assert.equal(matchesTagQuery(a,'#review #연구'),true);assert.equal(matchesTagQuery(b,'#연구'),false);assert.equal(matchesTagQuery(a,'ordinary'),null);
 const all={...data,tasks:[a,b,c]};assert.deepEqual(visibleTasks(all,'inbox',today,today,'#연구').map(t=>t.id),['a']);assert.deepEqual(visibleTasks(all,'inbox',today,today,'#REVIEW #연구').map(t=>t.id),['a']);
});
test('today timetable shortcut supports Windows/Mac and physical Korean keyboard layout, and rejects Alt/composition/partial chords',()=>{
 const base={key:'T',code:'KeyT',ctrlKey:true,metaKey:false,shiftKey:true,altKey:false,isComposing:false};
 assert(isTodayTimeTableShortcut(base));assert(isTodayTimeTableShortcut({...base,key:'ㅅ'}));assert(isTodayTimeTableShortcut({...base,ctrlKey:false,metaKey:true}));
 for(const change of [{shiftKey:false},{ctrlKey:false},{altKey:true},{isComposing:true},{key:'N',code:'KeyN'}])assert(!isTodayTimeTableShortcut({...base,...change}));
});
