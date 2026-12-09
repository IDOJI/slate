import assert from 'node:assert/strict';
import test from 'node:test';
import {taskGroupKey,visibleTasks} from '../src/domain';
import {moveTasksInView} from '../src/taskReorder';
import type {Change,Snapshot,Task,View} from '../src/types';
const day='2026-10-17',stamp=day+'T00:00:00.000Z';
const key=(value:number)=>String(value).padStart(30,'0');
const task=(id:string,index:number,patch:Partial<Task>={}):Task=>({id,title:id,notes:'preserved memo',categoryId:'work',sectionId:null,sortKey:key(index),scheduledDate:day,scheduledStartMinute:600,scheduledEndMinute:630,deadlineDate:day,ddayEnabled:true,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null,...patch});
const initial=(tasks:Task[]='ABCDE'.split('').map((id,index)=>task(id,(index+1)*100))):Snapshot=>({categories:['work','inbox','other'].map(id=>({id,name:id,sortKey:key(1),createdAt:stamp,updatedAt:stamp,deletedAt:null})),sections:[{id:'section',categoryId:'work',name:'Section',sortKey:key(100),createdAt:stamp,updatedAt:stamp,deletedAt:null}],tasks});
function apply(data:Snapshot,changes:Change[],manual=true):Snapshot{
 const next=structuredClone(data);for(const change of changes){assert.equal(change.entity,'tasks');const index=next.tasks.findIndex(task=>task.id===change.value.id);assert(index>=0);next.tasks[index]=change.value as Task;}
 if(manual)next.manualTaskGroups=[...new Set([...(next.manualTaskGroups??[]),...changes.map(change=>taskGroupKey(change.value as Task))])];
 return next;
}
const order=(data:Snapshot,view:View='category:work',query='',display:'hide'|'strike'='hide')=>visibleTasks(data,view,day,day,query,display).map(task=>task.id);
const move=(data:Snapshot,ids:string[],direction:-1|1,view:View='category:work',query='',display:'hide'|'strike'='hide',visible?:Set<string>)=>moveTasksInView(data,ids,direction,view,day,day,query,display,visible);

test('a scoped list preserves ownership at its outer edges, including a single selected task',()=>{
 const data=initial([task('A',100,{sectionId:'section'}),task('B',200,{sectionId:'section'}),task('Outside',300)]);
 for(const [ids,direction] of [[['A'],-1],[['B'],1],[['A','B'],-1],[['A','B'],1]] as const)
  assert.deepEqual(moveTasksInView(data,ids,direction,'category:work',day,day,'','hide',undefined,'section'),[]);
});
test('a scoped list moves selected runs within that list while unrelated rows remain untouched',()=>{
 const data=initial([task('A',100,{sectionId:'section'}),task('B',200,{sectionId:'section'}),task('C',300,{sectionId:'section'}),task('Outside',400)]);
 const changes=moveTasksInView(data,['B','C'], -1,'category:work',day,day,'','hide',undefined,'section');
 assert(changes.length>0);assert(changes.every(change=>(change.value as Task).sectionId==='section'));
 const result=apply(data,changes);assert.deepEqual(order(result).filter(id=>id!=='Outside'),['B','C','A']);
 assert.deepEqual(result.tasks.find(t=>t.id==='Outside'),data.tasks.find(t=>t.id==='Outside'));
});

test('a contiguous selection moves up/down together in visible order, not selection order',()=>{
 const data=initial();
 assert.deepEqual(order(apply(data,move(data,['C','B'],-1))),['B','C','A','D','E']);
 assert.deepEqual(order(apply(data,move(data,['B','C'],1))),['A','D','B','C','E']);
 assert.deepEqual(data,initial());
});
test('disjoint selected runs each move one position without reversing either partition',()=>{
 const data=initial();
 assert.deepEqual(order(apply(data,move(data,['B','D'],-1))),['B','A','D','C','E']);
 assert.deepEqual(order(apply(data,move(data,['B','D'],1))),['A','C','B','E','D']);
});
test('edge-clamped runs stay intact while other selected runs can move',()=>{
 const data=initial();
 assert.deepEqual(order(apply(data,move(data,['A','B','E'],-1))),['A','B','C','E','D']);
 assert.deepEqual(order(apply(data,move(data,['A','D','E'],1))),['B','A','C','D','E']);
 const terminal={...data,sections:[]};
 for(const direction of [-1,1] as const)assert.deepEqual(move(terminal,['A','B','C','D','E'],direction),[]);
});
test('first automatic-category batch move initializes the whole affected group once',()=>{
 const data=initial([task('A',500),task('B',100),task('C',900),task('D',300),task('elsewhere',50,{sectionId:'section'})]);
 const changes=move(data,['B','C'],-1),next=apply(data,changes);
 assert.deepEqual(order(next),['B','C','A','D','elsewhere']);
 assert.equal(new Set(changes.map(change=>change.value.id)).size,changes.length);
 assert.deepEqual(next.tasks.find(task=>task.id==='elsewhere'),data.tasks.find(task=>task.id==='elsewhere'));
 assert.deepEqual(order(apply(next,move(next,['B','C'],1))),['A','B','C','D','elsewhere']);
});
test('manual groups reuse ordering slots and do not emit unrelated row mutations',()=>{
 const data=initial();data.manualTaskGroups=['work::none'];
 const changes=move(data,['B','C'],1);
 assert.deepEqual(changes.map(change=>change.value.id).sort(),['B','C','D']);
 assert.deepEqual(order(apply(data,changes)),['A','D','B','C','E']);
});
test('batch moves preserve every task field except ordering and update timestamps',()=>{
 const data=initial(),changes=move(data,['B','D'],-1);
 for(const change of changes){const before=data.tasks.find(task=>task.id===change.value.id)!;assert.deepEqual({...change.value,sortKey:before.sortKey,updatedAt:before.updatedAt},before);}
});
test('hidden completed rows stay in their slots and cannot absorb a visible step',()=>{
 const data=initial([task('done',400,{completedAt:stamp}),...initial().tasks]);
 const next=apply(data,move(data,['B','C'],-1));
 assert.deepEqual(order(next),['B','C','A','D','E']);
 assert.deepEqual(order(next,'category:work','','strike'),['done','B','C','A','D','E']);
 assert.equal(next.tasks.find(task=>task.id==='done')!.completedAt,stamp);
});
test('visible completed category rows can move with an unfinished row',()=>{
 const data=initial([task('A',100,{completedAt:stamp}),task('B',200,{completedAt:stamp}),task('C',300),task('D',400)]);
 const next=apply(data,move(data,['B','C'],1,'category:work','','strike'));
 assert.deepEqual(order(next,'category:work','','strike'),['A','D','B','C']);
});
test('duplicate sort keys normalize safely into unique 30-digit ranks',()=>{
 const data=initial('ABCDE'.split('').map(id=>task(id,1)));data.manualTaskGroups=['work::none'];
 const next=apply(data,move(data,['B','C'],1));
 assert.deepEqual(order(next),['A','D','B','C','E']);
 assert.equal(new Set(next.tasks.map(task=>task.sortKey)).size,5);
 assert(next.tasks.every(task=>/^\d{30}$/.test(task.sortKey)));
});
test('multiple category/section selections move within each group, not across headings',()=>{
 const data=initial([...initial().tasks,task('S-A',100,{sectionId:'section'}),task('S-B',200,{sectionId:'section'}),task('S-C',300,{sectionId:'section'})]);
 const next=apply(data,move(data,['B','C','S-B','S-C'],-1));
 assert.deepEqual(order(next),['B','C','A','D','E','S-B','S-C','S-A']);
 assert.deepEqual(next.tasks.map(task=>task.sectionId),data.tasks.map(task=>task.sectionId));
});
test('Inbox boundaries move both multi-row and single-row selections into the next section',()=>{
 const data=initial([task('A',100),task('B',200),task('S',100,{sectionId:'section'})]);data.tasks.forEach(task=>task.categoryId='inbox');data.sections[0].categoryId='inbox';
 const next=apply(data,move(data,['A','B'],1,'inbox'));
 assert.deepEqual(order(next,'inbox'),['A','B','S']);
 assert(next.tasks.every(task=>task.sectionId==='section'));
 assert.equal((move(data,['B'],1,'inbox').find(change=>change.value.id==='B')!.value as Task).sectionId,'section');
});

function sectionFixture():Snapshot{
 const data=initial([task('L',100),...['A','B','C'].map((id,index)=>task(id,(index+1)*100,{sectionId:'one'})),...['D','E'].map((id,index)=>task(id,(index+1)*100,{sectionId:'two'}))]);
 data.sections=['one','empty','two'].map((id,index)=>({id,categoryId:'work',name:id,sortKey:key((index+1)*100),createdAt:stamp,updatedAt:stamp,deletedAt:null}));return data;
}
const sectionOrder=(data:Snapshot,id:string|null)=>visibleTasks(data,'category:work',day,day).filter(task=>task.sectionId===id).map(task=>task.id);
test('a boundary run moves through an empty section and into a populated one, then reverses',()=>{
 let data=sectionFixture();data=apply(data,move(data,['B','C'],1));
 assert.deepEqual(sectionOrder(data,'one'),['A']);assert.deepEqual(sectionOrder(data,'empty'),['B','C']);
 data=apply(data,move(data,['B','C'],1));assert.deepEqual(sectionOrder(data,'empty'),[]);assert.deepEqual(sectionOrder(data,'two'),['B','C','D','E']);
 data=apply(data,move(data,['B','C'],-1));assert.deepEqual(sectionOrder(data,'empty'),['B','C']);
 data=apply(data,move(data,['B','C'],-1));assert.deepEqual(sectionOrder(data,'one'),['A','B','C']);assert.deepEqual(sectionOrder(data,'two'),['D','E']);
});
test('moving up across the first heading appends the whole run to unsectioned tasks',()=>{
 const data=sectionFixture(),next=apply(data,move(data,['B','A'],-1));
 assert.deepEqual(sectionOrder(next,null),['L','A','B']);assert.deepEqual(sectionOrder(next,'one'),['C']);
});
test('disjoint selected runs keep their global order while crossing different boundaries',()=>{
 let data=sectionFixture();data=apply(data,move(data,['A','C'],1));
 assert.deepEqual(sectionOrder(data,'one'),['B','A']);assert.deepEqual(sectionOrder(data,'empty'),['C']);
 data=apply(data,move(data,['A','C'],1));assert.deepEqual(sectionOrder(data,'one'),['B']);assert.deepEqual(sectionOrder(data,'empty'),['A']);assert.deepEqual(sectionOrder(data,'two'),['C','D','E']);
});
test('visible selections from different sections cross only one heading per press',()=>{
 const data=sectionFixture(),next=apply(data,move(data,['C','D'],-1));
 assert.deepEqual(sectionOrder(next,'one'),['A','C','B']);assert.deepEqual(sectionOrder(next,'empty'),['D']);assert.deepEqual(sectionOrder(next,'two'),['E']);
});
test('a collapsed destination receives downward movers before its hidden active rows',()=>{
 const data=sectionFixture();data.sections=data.sections.filter(section=>section.id!=='empty');
 const next=apply(data,move(data,['B','C'],1,'category:work','','hide',new Set(['L','A','B','C'])));
 assert.deepEqual(sectionOrder(next,'two'),['B','C','D','E']);assert.deepEqual(sectionOrder(next,'one'),['A']);
});
test('a collapsed previous section receives upward movers after all its hidden rows',()=>{
 const data=sectionFixture();data.sections=data.sections.filter(section=>section.id!=='empty');
 const next=apply(data,move(data,['D','E'],-1,'category:work','','hide',new Set(['L','D','E'])));
 assert.deepEqual(sectionOrder(next,'one'),['A','B','C','D','E']);assert.deepEqual(sectionOrder(next,'two'),[]);
});
test('hidden completed rows and all task content survive a cross-section transaction',()=>{
 const data=sectionFixture();data.sections=data.sections.filter(section=>section.id!=='empty');data.tasks.push(task('Done',50,{sectionId:'two',completedAt:stamp}));
 const before=structuredClone(data),changes=move(data,['B','C'],1),next=apply(data,changes);
 assert.deepEqual(sectionOrder(next,'two'),['B','C','D','E']);assert.equal(new Set(changes.map(change=>change.value.id)).size,changes.length);
 for(const change of changes){const original=data.tasks.find(task=>task.id===change.value.id)!;assert.deepEqual({...change.value,sectionId:original.sectionId,sortKey:original.sortKey,updatedAt:original.updatedAt},original);}
 assert.deepEqual(data,before);assert.equal(next.tasks.find(task=>task.id==='Done')!.sectionId,'two');
});
test('deleted sections and sections in other categories are not boundary destinations',()=>{
 const data=sectionFixture();data.sections.push({...data.sections[0],id:'deleted',sortKey:key(400),deletedAt:stamp},{...data.sections[0],id:'other-category',categoryId:'other',sortKey:key(500)});
 assert.deepEqual(move(data,['D','E'],1),[]);
 const next=apply(data,move(data,['L','A'],-1));assert(next.tasks.every(task=>task.categoryId==='work'&&!['deleted','other-category'].includes(task.sectionId??'')));
});
test('cross-section ranks remain unique and planning repeated presses uses current membership',()=>{
 let data=sectionFixture();data.tasks.forEach(task=>{task.sortKey=key(1);});
 for(let index=0;index<2;index++)data=apply(data,move(data,['B','C'],1));
 const rows=data.tasks.filter(task=>task.sectionId==='two');assert.equal(new Set(rows.map(task=>task.sortKey)).size,rows.length);assert.deepEqual(sectionOrder(data,'two'),['B','C','D','E']);
});
test('date-grouped views preserve dates, category and section boundaries',()=>{
 for(const view of ['today','upcoming','dday','calendar'] as const){
  const rows:Task[]=initial().tasks.map(task=>({...task,scheduledDate:view==='upcoming'?'2026-10-18':day}));
  rows.push(task('other-date',50,{scheduledDate:view==='upcoming'?'2026-10-19':'2026-10-16',deadlineDate:'2026-10-16'}));
  const data=initial(rows),next=apply(data,move(data,['B','C','other-date'],1,view),false);
  assert.deepEqual(order(next,view).filter(id=>id!=='other-date'),['A','D','B','C','E']);
  assert.deepEqual(next.tasks.map(task=>[task.categoryId,task.sectionId,task.scheduledDate,task.deadlineDate]),data.tasks.map(task=>[task.categoryId,task.sectionId,task.scheduledDate,task.deadlineDate]));
 }
});
test('search and explicit visible IDs do not reorder filtered or collapsed rows',()=>{
 const data=initial();data.tasks.find(task=>task.id==='C')!.notes='hidden';
 const next=apply(data,move(data,['B','D'],1,'today','preserved'),false);
 assert.deepEqual(order(next,'today','preserved'),['A','E','B','D']);
 assert.deepEqual(next.tasks.find(task=>task.id==='C'),data.tasks.find(task=>task.id==='C'));
 const only=new Set(['A','B','D','E']);
 assert.deepEqual(order(apply(initial(),move(initial(),['B','D'],-1,'category:work','','hide',only))),['B','D','C','A','E']);
});
test('empty/stale selections and read-only/special views are no-ops',()=>{
 const data=initial();
 for(const ids of [[],['missing'],['missing','missing']])assert.deepEqual(move(data,ids,1),[]);
 for(const view of ['trash','timetable','routines','recovery','attachments'] as const)assert.deepEqual(move(data,['B','C'],1,view),[]);
});
test('repeated queued-style planning on latest snapshots preserves blocks and reverses',()=>{
 let data=initial();for(let index=0;index<2;index++)data=apply(data,move(data,['B','C'],1));
 assert.deepEqual(order(data),['A','D','E','B','C']);
 for(let index=0;index<2;index++)data=apply(data,move(data,['B','C'],-1));
 assert.deepEqual(order(data),['A','B','C','D','E']);
});
test('all multi-selection masks preserve stable selected/unselected ordering and row identity',()=>{
 for(let mask=1;mask<32;mask++){
  const data=initial(),ids=data.tasks.filter((_,index)=>mask&(1<<index)).map(task=>task.id);if(ids.length<2)continue;
  for(const direction of [-1,1] as const){
   const next=apply(data,move(data,ids,direction)),result=order(next);
   assert.deepEqual(result.filter(id=>ids.includes(id)),ids);
   assert.deepEqual(result.filter(id=>!ids.includes(id)),data.tasks.map(task=>task.id).filter(id=>!ids.includes(id)));
   assert.deepEqual([...result].sort(),['A','B','C','D','E']);
  }
 }
});
