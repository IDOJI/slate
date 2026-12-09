import assert from 'node:assert/strict';
import test from 'node:test';
import {active} from '../src/domain';
import {parseQuickInput} from '../src/quickInput';
import {editableTaskTitle,prepareQuickTask,prepareQuickTaskEdit,type QuickTaskContext} from '../src/quickTask';
import type {Category,Change,Section,Snapshot,Task} from '../src/types';

const today='2026-09-11',now='2026-09-11T00:00:00.000Z';
const key=(n:number)=>String(n).padStart(30,'0');
const category=(id:string,name:string,sortKey='0000000000'):Category=>({id,name,sortKey,createdAt:now,updatedAt:now,deletedAt:null});
const task=(id:string,sortKey:string,sectionId:string|null='alpha'):Task=>({id,title:id,categoryId:'work',sectionId,sortKey,notes:'',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:now,updatedAt:now});
const snapshot=():Snapshot=>({
  categories:[category('inbox','수집함','a0'),category('work','박사과정')],
  sections:[{...category('alpha','논문'),categoryId:'work'}],
  tasks:[task('a',key(100)),task('b',key(200)),task('loose',key(100),null)],
});
const context:QuickTaskContext={categoryId:'work',sectionId:'alpha',afterId:'a',scheduledDate:'2026-09-13',deadlineDate:'2026-10-01',ddayEnabled:true};
function apply(data:Snapshot,changes:Change[]):Snapshot{
  const result=structuredClone(data);
  for(const change of changes){
    const rows=result[change.entity] as (Category|Section|Task)[],index=rows.findIndex(row=>row.id===change.value.id);
    if(index<0)rows.push(change.value);else rows[index]=change.value;
  }
  return result;
}

test('new categories and tasks form one parent-first mutation with parsed metadata',()=>{
  const data=snapshot(),before=structuredClone(data);
  const result=prepareQuickTask(data,context,'교재 공부 ##"새 카테고리" @오늘 $30',today);
  assert.deepEqual(result.changes.map(c=>c.entity),['categories','tasks']);
  const parent=result.changes[0].value as Category;
  assert.equal(parent.name,'새 카테고리');
  assert.equal(parent.deletedAt,null);
  assert.equal(result.task.categoryId,parent.id);
  assert.equal(result.task.sectionId,null);
  assert.equal(result.task.title,'교재 공부');
  assert.equal(result.task.scheduledDate,today);
  assert.equal(result.task.deadlineDate,'2026-10-11');
  assert.equal(result.task.ddayEnabled,true);
  assert.deepEqual(data,before);
  const saved=apply(data,result.changes);
  assert.equal(saved.categories.length,data.categories.length+1);
  assert.equal(saved.tasks.length,data.tasks.length+1);
  assert.deepEqual(saved.tasks.filter(t=>t.id!==result.task.id),data.tasks);
});

test('explicit existing categories reuse the row and reset section and after-task context',()=>{
  const data=snapshot();
  const result=prepareQuickTask(data,context,'공부 ##박사과정',today);
  assert.equal(result.changes.some(c=>c.entity==='categories'),false);
  assert.equal(result.task.categoryId,'work');
  assert.equal(result.task.sectionId,null);
  assert.ok(result.task.sortKey<data.tasks.find(t=>t.id==='loose')!.sortKey);
  const inbox=prepareQuickTask(data,context,'기록 ##수집함',today);
  assert.equal(inbox.task.categoryId,'inbox');
  assert.equal(inbox.task.sectionId,null);
});

test('without a category directive, selected category, section, insertion point and date context survive',()=>{
  const data=snapshot(),result=prepareQuickTask(data,context,'  다음  공부  ',today);
  assert.equal(result.task.categoryId,'work');
  assert.equal(result.task.sectionId,'alpha');
  assert.equal(result.task.title,'다음  공부');
  assert.equal(result.task.scheduledDate,context.scheduledDate);
  assert.equal(result.task.deadlineDate,context.deadlineDate);
  assert.equal(result.task.ddayEnabled,true);
  assert.deepEqual(active(apply(data,result.changes).tasks).filter(t=>t.sectionId==='alpha').map(t=>t.id),['a',result.task.id,'b']);
  const literal=prepareQuickTask(data,context,'공부 \\#새분류',today);
  assert.equal(literal.task.title,'공부 #새분류');
  assert.equal(literal.task.sectionId,'alpha');
  assert.equal(literal.changes.some(c=>c.entity==='categories'),false);
});

test('explicit date metadata overrides only its own context and D-Day remains opt-in',()=>{
  const data=snapshot();
  const scheduled=prepareQuickTask(data,context,'공부 @오늘',today).task;
  assert.equal(scheduled.scheduledDate,today);
  assert.equal(scheduled.deadlineDate,context.deadlineDate);
  assert.equal(scheduled.ddayEnabled,true);
  const countdown=prepareQuickTask(data,{...context,ddayEnabled:false},'공부 $0',today).task;
  assert.equal(countdown.scheduledDate,context.scheduledDate);
  assert.equal(countdown.deadlineDate,today);
  assert.equal(countdown.ddayEnabled,true);
  const ordinary=prepareQuickTask(data,{categoryId:'inbox',sectionId:null},'기록 @오늘',today).task;
  assert.equal(ordinary.deadlineDate,null);
  assert.equal(ordinary.ddayEnabled,false);
});

test('reparsing the latest snapshot reuses a category created since the input preview',()=>{
  const data=snapshot(),text='공부 ##신규분류';
  assert.equal(parseQuickInput(text,data.categories,today).newCategoryName,'신규분류');
  data.categories.push(category('arrived','신규분류','0000000001'));
  const result=prepareQuickTask(data,context,text,today);
  assert.equal(result.task.categoryId,'arrived');
  assert.equal(result.changes.some(c=>c.entity==='categories'),false);
  const first=prepareQuickTask(snapshot(),context,text,today);
  const saved=apply(snapshot(),first.changes);
  const second=prepareQuickTask(saved,context,text,today);
  assert.equal(second.task.categoryId,first.task.categoryId);
  assert.equal(second.changes.some(c=>c.entity==='categories'),false);
});

test('trashed names create a new category without restoring the old category or its children',()=>{
  const data=snapshot(),old={...category('retired','옛분류','0000000009'),deletedAt:now};
  data.categories.push(old);
  data.tasks.push({...task('old-task',key(1),null),categoryId:'retired',deletedAt:now});
  const before=structuredClone(data),result=prepareQuickTask(data,context,'새 공부 ##옛분류',today);
  const created=result.changes[0].value as Category;
  assert.notEqual(created.id,old.id);
  assert.equal(created.name,old.name);
  assert.ok(created.sortKey>old.sortKey);
  assert.equal(result.task.categoryId,created.id);
  assert.deepEqual(data,before);
  const saved=apply(data,result.changes);
  assert.deepEqual(saved.categories.find(c=>c.id===old.id),old);
  assert.deepEqual(saved.tasks.find(t=>t.id==='old-task'),data.tasks.find(t=>t.id==='old-task'));
});

test('invalid input never returns a partial category mutation or changes the snapshot',()=>{
  const data=snapshot(),before=structuredClone(data);
  for(const text of ['공부 ##신규 @20260229','공부 ##신규 $-1','공부 ##신규 ##다른분류','##신규',' ##신규 @오늘 $30 ',`공부 ##${'가'.repeat(121)}`,'공부 ##""','공부 ##"새\n이름"','공부 ##"신규"[missing]',`${'가'.repeat(501)} ##신규`]){
    assert.throws(()=>prepareQuickTask(data,context,text,today),Error,text);
    assert.deepEqual(data,before,text);
  }
  const valid=prepareQuickTask(data,context,`${'가'.repeat(500)} ##신규`,today);
  assert.equal(valid.task.title.length,500);
  assert.equal(valid.changes[0].entity,'categories');
});

test('latest duplicate display names remain an error while explicit stable identities select correctly',()=>{
  const data=snapshot();
  data.categories.push(category('one','중복','0000000001'),category('two','중복','0000000002'));
  const before=structuredClone(data);
  assert.throws(()=>prepareQuickTask(data,context,'공부 ##중복',today),/이름이 같은 카테고리/);
  assert.deepEqual(data,before);
  const selected=prepareQuickTask(data,context,'공부 ##"중복"[two]',today);
  assert.equal(selected.task.categoryId,'two');
  assert.equal(selected.task.sectionId,null);
  assert.equal(selected.changes.some(c=>c.entity==='categories'),false);
});

test('inline plain-title edits retain latest task metadata, completion, membership, order and time block',()=>{
  const data=snapshot();
  data.tasks[0]={...data.tasks[0],notes:'latest note',completedAt:now,scheduledDate:today,scheduledStartMinute:540,scheduledEndMinute:600,deadlineDate:'2026-10-01',ddayEnabled:true};
  const before=structuredClone(data),result=prepareQuickTaskEdit(data,'a','바꾼 제목',today);
  assert.equal(result.changes.length,1);
  assert.equal(result.task.title,'바꾼 제목');
  assert.deepEqual({...result.task,title:data.tasks[0].title,updatedAt:data.tasks[0].updatedAt},data.tasks[0]);
  assert.deepEqual(data,before);
});

test('inline metadata changes dates and D-Day while preserving an existing time block',()=>{
  const data=snapshot();
  data.tasks[0]={...data.tasks[0],scheduledDate:today,scheduledStartMinute:0,scheduledEndMinute:60};
  const result=prepareQuickTaskEdit(data,'a','시험 준비 @내일 $30',today);
  assert.equal(result.task.title,'시험 준비');
  assert.equal(result.task.scheduledDate,'2026-09-12');
  assert.equal(result.task.scheduledStartMinute,0);
  assert.equal(result.task.scheduledEndMinute,60);
  assert.equal(result.task.deadlineDate,'2026-10-11');
  assert.equal(result.task.ddayEnabled,true);
  assert.equal(result.task.sectionId,'alpha');
  assert.equal(result.task.sortKey,data.tasks[0].sortKey);
});

test('an explicit current category keeps its section while a different category inserts at its top',()=>{
  const data=snapshot();
  const same=prepareQuickTaskEdit(data,'a','공부 ##박사과정',today);
  assert.equal(same.task.sectionId,'alpha');
  assert.equal(same.task.sortKey,data.tasks[0].sortKey);
  data.tasks.push({...task('inbox-first',key(1),null),categoryId:'inbox',completedAt:now});
  data.tasks[0]={...data.tasks[0],scheduledDate:today,scheduledStartMinute:540,scheduledEndMinute:600};
  const before=structuredClone(data),moved=prepareQuickTaskEdit(data,'a','옮긴 공부 ##수집함',today);
  assert.equal(moved.task.id,'a');
  assert.equal(moved.task.categoryId,'inbox');
  assert.equal(moved.task.sectionId,null);
  assert.equal(moved.task.scheduledDate,today);
  assert.equal(moved.task.scheduledStartMinute,540);
  assert.equal(moved.task.scheduledEndMinute,600);
  const saved=apply(data,moved.changes);
  assert.deepEqual(active(saved.tasks).filter(t=>t.categoryId==='inbox').map(t=>t.id),['a','inbox-first']);
  assert.equal(saved.tasks.find(t=>t.id==='inbox-first')!.completedAt,now);
  assert.deepEqual(saved.tasks.find(t=>t.id==='b'),data.tasks.find(t=>t.id==='b'));
  assert.deepEqual(data,before);
});

test('inline edits create a missing category atomically without recreating the task',()=>{
  const data=snapshot(),original=data.tasks[0];
  const edited=prepareQuickTaskEdit(data,'a','개정 교재 ##"새 연구" @오늘 $20260930',today);
  assert.deepEqual(edited.changes.map(c=>c.entity),['categories','tasks']);
  assert.equal((edited.changes[0].value as Category).name,'새 연구');
  assert.equal(edited.task.categoryId,edited.changes[0].value.id);
  assert.equal(edited.task.id,original.id);
  assert.equal(edited.task.createdAt,original.createdAt);
  assert.equal(edited.task.sectionId,null);
  assert.equal(edited.task.title,'개정 교재');
  assert.equal(edited.task.scheduledDate,today);
  assert.equal(edited.task.deadlineDate,'2026-09-30');
  assert.equal(apply(data,edited.changes).tasks.length,data.tasks.length);
  data.categories.push(category('arrived','새 연구','0000000001'));
  const reused=prepareQuickTaskEdit(data,'a','공부 ##"새 연구"',today);
  assert.equal(reused.task.categoryId,'arrived');
  assert.equal(reused.changes.some(c=>c.entity==='categories'),false);
});

test('inline edit validation prevents partial writes and rejects missing or archived tasks and parents',()=>{
  const data=snapshot(),before=structuredClone(data);
  for(const raw of ['공부 ##신규 @20260229','공부 ##신규 ##다른분류','##신규','',`${'가'.repeat(501)} ##신규`,'공부 ##"기존"[missing]']){
    assert.throws(()=>prepareQuickTaskEdit(data,'a',raw,today),Error,raw);
    assert.deepEqual(data,before);
  }
  assert.throws(()=>prepareQuickTaskEdit(data,'missing','공부',today),/수정할 할 일/);
  for(const alter of [(data:Snapshot)=>{data.tasks[0].deletedAt=now;},(data:Snapshot)=>{data.categories.find(c=>c.id==='work')!.deletedAt=now;},(data:Snapshot)=>{data.sections[0].categoryId='inbox';}]){
    const changed=structuredClone(data);alter(changed);
    assert.throws(()=>prepareQuickTaskEdit(changed,'a','공부 ##신규',today),/수정할 할 일/);
  }
});

test('editable title escaping roundtrips literal marker and backslash prefixes without creating metadata',()=>{
  const titles=['#태그 @오늘 $30','#"문자 그대로" 메모','a@example.com C# 공부','두  칸 #태그',String.raw`\#태그 \@오늘 \$30`,String.raw`\\#태그 \\파일`,String.raw`\파일`,String.raw`끝 \\`];
  for(const title of titles){
    const data=snapshot();data.tasks[0].title=title;
    const raw=editableTaskTitle(title),parsed=parseQuickInput(raw,data.categories,today);
    assert.equal(parsed.title,title,raw);
    assert.equal(parsed.tokens.length,0,raw);
    assert.deepEqual(parsed.errors,[],raw);
    const result=prepareQuickTaskEdit(data,'a',raw,today);
    assert.equal(result.task.title,title,raw);
    assert.equal(result.task.categoryId,'work');
    assert.equal(result.task.sectionId,'alpha');
    assert.equal(result.changes.length,1);
  }
});

test('new metadata appended after an escaped literal title changes only the requested fields',()=>{
  const data=snapshot();data.tasks[0].title='#예시 @오늘 $30';
  const edited=prepareQuickTaskEdit(data,'a',`${editableTaskTitle(data.tasks[0].title)} ##수집함 @내일`,today);
  assert.equal(edited.task.title,data.tasks[0].title);
  assert.equal(edited.task.categoryId,'inbox');
  assert.equal(edited.task.scheduledDate,'2026-09-12');
  assert.equal(edited.task.deadlineDate,null);
  assert.equal(edited.task.ddayEnabled,false);
});

test('quick creation retains requested time blocks while inline moves retain unmentioned deadlines',()=>{
  const data=snapshot(),created=prepareQuickTask(data,{categoryId:'work',sectionId:null,scheduledDate:today,scheduledStartMinute:1380,scheduledEndMinute:1440},'공부 @내일',today);
  assert.equal(created.task.scheduledDate,'2026-09-12');
  assert.equal(created.task.scheduledStartMinute,1380);
  assert.equal(created.task.scheduledEndMinute,1440);
  data.tasks[0]={...data.tasks[0],deadlineDate:'2026-10-01',ddayEnabled:true};
  const moved=prepareQuickTaskEdit(data,'a','공부 ##수집함',today);
  assert.equal(moved.task.deadlineDate,'2026-10-01');
  assert.equal(moved.task.ddayEnabled,true);
});
