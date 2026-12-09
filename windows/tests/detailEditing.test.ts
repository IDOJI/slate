import assert from 'node:assert/strict';import test from 'node:test';
import {detailMinute,detailTimePatch} from '../src/taskDetailModel';
import {insertChecklistItem,insertChecklistItems,moveChecklistItem} from '../src/checklistEditing';
import {formatTaskNotes,parseTaskNotes} from '../src/subtasks';
import type {Task} from '../src/types';
const task:Task={id:'test',title:'Synthetic',notes:'Memo',categoryId:'inbox',sectionId:null,sortKey:'1',createdAt:'2026-10-09T00:00:00Z',updatedAt:'2026-10-09T00:00:00Z',deletedAt:null,completedAt:null,ddayEnabled:false,scheduledDate:'2026-10-09',scheduledStartMinute:540,scheduledEndMinute:600,deadlineDate:'2026-10-22'};
test('detail time formatting retains midnight/end of day and empty placement',()=>{assert.equal(detailMinute(0),'00:00');assert.equal(detailMinute(1440),'24:00');assert.equal(detailMinute(null),'');assert.equal(detailMinute(575),'09:35');});
test('valid time edits patch only start/end, and unchanged values do not save',()=>{assert.deepEqual(detailTimePatch(task,'09:00','10:00'),{patch:null,error:''});assert.deepEqual(detailTimePatch(task,' 10:00 ','11:30').patch,{scheduledStartMinute:600,scheduledEndMinute:690});assert.deepEqual(detailTimePatch(task,'23:30','24:00').patch,{scheduledStartMinute:1410,scheduledEndMinute:1440});assert.equal(task.scheduledStartMinute,540);});
test('invalid/reversed/incomplete times never mutate or round user data',()=>{for(const [a,b]of [['24:00','24:00'],['10:00','09:00'],['09:00','09:00'],['9:00','10:00'],['09:60','10:00'],['09:00',''],['','10:00'],['ab:cd','10:00'],['-1:00','10:00']]){const result=detailTimePatch(task,a,b);assert.equal(result.patch,null);assert.ok(result.error);}});
test('unscheduled tasks require a date and clearing times retains dates and identity',()=>{assert.ok(detailTimePatch({...task,scheduledDate:null},'09:00','10:00').error);assert.deepEqual(detailTimePatch(task,'','').patch,{scheduledStartMinute:null,scheduledEndMinute:null});assert.equal(detailTimePatch({...task,scheduledStartMinute:null,scheduledEndMinute:null},'','').patch,null);});
const notes={memo:'Original memo\n- [ ] plain text preserved',subtasks:[{id:'a',title:'First',completed:true},{id:'b',title:'Second',completed:false}]};
test('checklist insertion after any row trims only the new title and preserves existing IDs/content',()=>{const next=insertChecklistItem(notes,'  새 항목  ',1,'new')!;assert.deepEqual(next.subtasks.map(item=>item.id),['a','new','b']);assert.equal(next.subtasks[1].title,'새 항목');assert.deepEqual(next.subtasks[0],notes.subtasks[0]);assert.equal(next.memo,notes.memo);assert.equal(notes.subtasks.length,2);});
test('checklist keyboard creation rejects whitespace, duplicate IDs, oversized titles and full lists',()=>{assert.equal(insertChecklistItem(notes,' ',0,'new'),null);assert.equal(insertChecklistItem(notes,'Test',0,'a'),null);assert.equal(insertChecklistItem(notes,'x'.repeat(501),0,'new'),null);const full={...notes,subtasks:Array.from({length:100},(_,i)=>({id:String(i),title:'Synthetic',completed:false}))};assert.equal(insertChecklistItem(full,'Test',0,'new'),null);});
test('checklist insertion bounds clamp safely and sequential entries retain their order',()=>{const first=insertChecklistItem(notes,'First new',-4,'x')!,second=insertChecklistItem(first,'Next new',1,'y')!,end=insertChecklistItem(second,'Last',99,'z')!;assert.deepEqual(end.subtasks.map(item=>item.id),['x','y','a','b','z']);});
test('keyboard checklist reorder moves one row without changing memo/completion and boundaries are no-ops',()=>{assert.deepEqual(moveChecklistItem(notes,'b',-1)?.subtasks.map(item=>item.id),['b','a']);assert.equal(moveChecklistItem(notes,'a',-1),null);assert.equal(moveChecklistItem(notes,'b',1),null);assert.equal(moveChecklistItem(notes,'missing',-1),null);assert.deepEqual(moveChecklistItem(notes,'b',-1)?.subtasks[1],notes.subtasks[0]);});
test('new checklist interactions round-trip through the unchanged notes/sync suffix',()=>{const inserted=insertChecklistItem(notes,'Keyboard entry',1,'new')!,moved=moveChecklistItem(inserted,'new',-1)!;assert.deepEqual(parseTaskNotes(formatTaskNotes(moved)),moved);assert.equal(parseTaskNotes(formatTaskNotes(moved)).memo,notes.memo);});

test('multiline entry inserts every row atomically and preserves metadata, existing content and input',()=>{
 const before={...notes,tags:['Research'],priority:{important:true,urgent:false}},original=structuredClone(before);
 const next=insertChecklistItems(before,['  첫 줄  ','Second line','最終行'],1,['x','y','z'])!;
 assert.deepEqual(next.subtasks.map(i=>i.id),['a','x','y','z','b']);assert.deepEqual(next.subtasks.slice(1,4).map(i=>i.title),['첫 줄','Second line','最終行']);
 assert(next.subtasks.slice(1,4).every(i=>!i.completed));assert.deepEqual(next.tags,before.tags);assert.deepEqual(next.priority,before.priority);assert.deepEqual(before,original);
 assert.deepEqual(parseTaskNotes(formatTaskNotes(next)),next);
});

test('oversized and invalid pasted lists are rejected whole, without truncation or partial changes',()=>{
 const original=structuredClone(notes),full={...notes,subtasks:Array.from({length:99},(_,i)=>({id:'existing-'+i,title:'Existing',completed:false}))};
 assert.equal(insertChecklistItems(full,['First','Second'],10,['x','y']),null);
 for(const [titles,ids] of [[['First','x'.repeat(501)],['x','y']],[['First',' '],['x','y']],[['First','Second'],['x','x']],[['First'],['a']],[['First'],[]],[[],[]]] as [string[],string[]][])
  assert.equal(insertChecklistItems(notes,titles,1,ids),null);
 assert.deepEqual(notes,original);assert.equal(full.subtasks.length,99);
});
