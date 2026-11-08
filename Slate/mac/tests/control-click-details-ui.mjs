// Synthetic data only. Exercise both event orders emitted around a Mac secondary click.
import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';
const h=await nativeHarness('control-click-details');
let p;
const row=id=>p.locator(`.task-row[data-task-id="${id}"]`);
const detail=()=>p.getByRole('textbox',{name:'할 일 제목 수정',exact:true});
const close=()=>p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();
const stableDetail=async title=>{await detail().waitFor();assert.equal(await detail().inputValue(),title);await p.waitForTimeout(150);assert.equal(await detail().inputValue(),title);};
const event=async(target,type,extra={})=>target.dispatchEvent(type,{bubbles:true,cancelable:true,button:0,ctrlKey:true,...extra});
try{
 p=await h.boot();const stamp=new Date().toISOString(),base={createdAt:stamp,updatedAt:stamp,deletedAt:null};
 const category={...base,id:'control-project',name:'Synthetic Control Project',sortKey:'001'};
 const section={...base,id:'control-section',categoryId:category.id,name:'Synthetic Group',sortKey:'001'};
 const task={...base,id:'control-a',title:'Synthetic Control A',categoryId:category.id,sectionId:section.id,sortKey:'001',notes:'Synthetic memo',scheduledDate:'2026-11-08',scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:'2026-11-09',ddayEnabled:true,completedAt:null};
 await h.call('mutation',{changes:[{entity:'categories',value:category},{entity:'sections',value:section},{entity:'tasks',value:task},{entity:'tasks',value:{...task,id:'control-b',title:'Synthetic Control B',sortKey:'002'}}]});
 await h.close();p=await h.boot();await p.locator('[data-category-id="control-project"]').click();
 const baseline=await h.snapshot(),writes=h.mutationLog.length;
 await event(row(task.id),'contextmenu');await stableDetail(task.title);
 await event(row(task.id),'click');await stableDetail(task.title);await close();
 h.check('Mac contextmenu followed by Control-click keeps details open (original flicker regression)');
 for(const selector of ['.task-text>span','.check-circle','.task-important-star','.task-badges','.dday-pin']){
  const target=row(task.id).locator(selector);
  await event(target,'click');await stableDetail(task.title);
  await event(target,'contextmenu');await stableDetail(task.title);await close();
  await event(target,'contextmenu');await stableDetail(task.title);
  await event(target,'click');await stableDetail(task.title);await close();
 }
 assert.deepEqual(await h.snapshot(),baseline);assert.equal(h.mutationLog.length,writes);
 h.check('Control-click on titles, completion, importance, badges and D-Day buttons only opens details in either event order');
 await event(row(task.id),'click',{shiftKey:true});await stableDetail(task.title);
 await event(row(task.id),'dblclick');await stableDetail(task.title);assert.equal(await p.locator('[data-edit-task-id]').count(),0);await close();
 await row(task.id).click({button:'right'});await stableDetail(task.title);await close();
 await row(task.id).focus();await p.keyboard.press('Shift+F10');await stableDetail(task.title);await close();
 await row(task.id).click();await row('control-b').click({modifiers:['Meta']});assert.equal(await p.locator('.task-row[aria-selected=true]').count(),2);assert.equal(await detail().count(),0);
 await row('control-b').dblclick();await p.getByRole('combobox',{name:'할 일 바로 수정',exact:true}).waitFor();await p.keyboard.press('Escape');
 assert.deepEqual(await h.snapshot(),baseline);assert.equal(h.mutationLog.length,writes);
 h.check('Control double-click stays in details; right-click, keyboard context, Command selection and ordinary double-click retain their behavior');
 await row(task.id).dblclick();const inline=p.getByRole('combobox',{name:'할 일 바로 수정',exact:true});await inline.fill('Synthetic edited once');h.setMutationDelay(100);
 await row('control-b').evaluate(node=>{for(const type of ['contextmenu','click'])node.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,button:0,ctrlKey:true}));});
 await stableDetail('Synthetic Control B');assert.equal(h.mutationLog.length,writes+1);await close();h.setMutationDelay(0);
 await row(task.id).dblclick();await inline.fill('Synthetic retry');h.failNextMutation('Synthetic Control save failure');
 await event(row('control-b'),'click');await p.getByRole('status').filter({hasText:'Synthetic Control save failure'}).waitFor();assert.equal(await detail().count(),0);assert.equal(await inline.inputValue(),'Synthetic retry');
 await event(row('control-b'),'click');await stableDetail('Synthetic Control B');await close();
 assert.equal((await h.snapshot()).tasks.find(t=>t.id===task.id).title,'Synthetic retry');
 h.check('Paired events save inline edits once; failed saves preserve the editor and allow retry');
 await h.close();p=await h.boot({host:'windows'});await p.locator('[data-category-id="control-project"]').click();
 await row(task.id).click();await event(row('control-b'),'click');assert.equal(await p.locator('.task-row[aria-selected=true]').count(),2);assert.equal(await detail().count(),0);
 await row(task.id).click({button:'right'});await stableDetail('Synthetic retry');await close();assert.deepEqual(h.errors,[]);
 h.check('Windows Control-click remains multi-selection and right-click still opens details');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);throw error;}
