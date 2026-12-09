import assert from 'node:assert/strict';
import path from 'node:path';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.147';
const h=await nativeHarness('task-context-details');
let p;
const row=id=>p.locator(`.task-row[data-task-id="${id}"]`),title=()=>p.getByRole('textbox',{name:'할 일 제목 수정',exact:true});
const project=()=>p.locator('[data-category-id="context-project"]');
const close=()=>p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();
const detail=async expected=>{await title().waitFor();assert.equal(await title().inputValue(),expected);assert.equal(await p.getByRole('menu').count(),0);};
const history=async view=>{await p.locator('.sidebar-settings').click();await p.getByRole('tab',{name:'기록',exact:true}).click();await p.locator(`[data-history-view="${view}"]`).click();};
try{
 p=await h.boot();assert.equal((await h.call('metadata')).version,process.env.SLATE_UI_RELEASE.replace('release-v',''));
 const dates=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};return {today:key(0),next:key(1)};}),stamp=new Date().toISOString(),base={createdAt:stamp,updatedAt:stamp,deletedAt:null};
 const category={...base,id:'context-project',name:'Synthetic Project',sortKey:'001'},section={...base,id:'context-group',categoryId:category.id,name:'Synthetic Group',sortKey:'001'};
 const notes='Synthetic memo https://example.com/context\n\n<!-- slate-subtasks:v1 -->\n[{"id":"context-child","title":"Synthetic child","completed":false}]';
 const task={...base,id:'context-root',title:'Synthetic root',categoryId:category.id,sectionId:null,sortKey:'001',notes,scheduledDate:dates.today,scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:dates.next,ddayEnabled:true,completedAt:null};
 const tasks=[task,{...task,id:'context-grouped',title:'Synthetic grouped',sortKey:'002',sectionId:section.id},
  {...task,id:'context-inbox',title:'Synthetic inbox',categoryId:'inbox',sortKey:'003'},
  {...task,id:'context-future',title:'Synthetic future',scheduledDate:dates.next,sortKey:'004'},
  {...task,id:'context-completed',title:'Synthetic completed',completedAt:stamp,sortKey:'005'},
  {...task,id:'context-archived',title:'Synthetic archived',deletedAt:stamp,sortKey:'006'}];
 await h.call('mutation',{changes:[{entity:'categories',value:category},{entity:'sections',value:section},...tasks.map(value=>({entity:'tasks',value}))]});await h.close();p=await h.boot();await project().click();
 const baseline=(await h.snapshot()).tasks,pending=(await h.call('metadata')).pendingCount;
 await row('context-root').click({button:'right',position:{x:70,y:20}});await detail(task.title);assert.equal(await p.getByRole('complementary',{name:'할 일 자세히',exact:true}).count(),1);await close();
 await row('context-grouped').locator('.task-text>span').click({button:'right'});await detail('Synthetic grouped');await close();
 await row('context-root').locator('.task-badges').click({button:'right'});await detail(task.title);await close();
 await row('context-root').locator('.check-circle').click({button:'right'});await detail(task.title);await close();
 h.check('Project root/group rows, title, badges and checkbox right-clicks open matching details without completing a task');
 await row('context-root').click();await row('context-future').click({modifiers:['Shift']});assert((await p.locator('.task-row[aria-selected=true]').count())>1);
 await row('context-grouped').click({button:'right',position:{x:70,y:20}});await detail('Synthetic grouped');assert.equal(await p.locator('.task-row[aria-selected=true]').count(),1);
 await row('context-root').click({button:'right',position:{x:70,y:20}});await detail(task.title);await close();assert.deepEqual((await h.snapshot()).tasks,baseline);assert.equal((await h.call('metadata')).pendingCount,pending);
 h.check('Right-click chooses the clicked task and switches an open panel without changing any stored fields or creating writes');
 await row('context-grouped').focus();await p.keyboard.press('Shift+F10');await detail('Synthetic grouped');await close();
 await row('context-root').focus();await p.keyboard.press('ContextMenu');await detail(task.title);await close();
 await row('context-root').click();await p.evaluate(()=>document.activeElement?.blur());await p.keyboard.press('Shift+F10');await detail(task.title);await close();
 h.check('Shift+F10 and the context-menu key open row details; keyboard selection works even when a row has no DOM focus');
 for(const [view,id,expected] of [['inbox','context-inbox','Synthetic inbox'],['today','context-root',task.title],['upcoming','context-future','Synthetic future'],['calendar','context-root',task.title]]){
  await p.locator(`[data-global-action="${view}"]`).click();await row(id).click({button:'right',position:{x:70,y:20}});await detail(expected);await close();
 }
 await p.locator('[data-global-action=search]').click();await p.getByRole('combobox',{name:'할 일 검색',exact:true}).fill('Synthetic grouped');await row('context-grouped').click({button:'right',position:{x:70,y:20}});await detail('Synthetic grouped');await close();
 assert.deepEqual((await h.snapshot()).tasks,baseline);
 h.check('Inbox, Today, Upcoming, Calendar and search results share right-click detail access');
 await project().click();await row('context-root').dblclick();const inline=()=>p.getByRole('combobox',{name:'할 일 바로 수정',exact:true});await inline().fill('Synthetic root edited');
 await p.evaluate(()=>{window.__SLATE_TEST_BRIDGE__=async(method,args)=>{if(method==='mutation')throw Error('Synthetic inline save failure');return window.testBridge(method,args);};});
 await row('context-grouped').click({button:'right',position:{x:70,y:20}});await p.getByRole('status').filter({hasText:'Synthetic inline save failure'}).waitFor();assert.equal(await inline().inputValue(),'Synthetic root edited');assert.equal(await title().count(),0);assert.deepEqual((await h.snapshot()).tasks,baseline);
 await p.evaluate(()=>{delete window.__SLATE_TEST_BRIDGE__;});await row('context-grouped').click({button:'right',position:{x:70,y:20}});await detail('Synthetic grouped');await h.until(data=>data.tasks.find(t=>t.id===task.id).title==='Synthetic root edited');await close();
 h.check('Inline edits save before opening another task; failed writes keep the editor/draft available for retry');
 await row('context-root').click();await p.keyboard.press('Control+n');const draft=()=>p.getByRole('combobox',{name:'새 할 일 제목',exact:true});await draft().fill('Synthetic unsubmitted draft');
 const unsaved=await h.snapshot();await row('context-grouped').click({button:'right',position:{x:70,y:20}});await detail('Synthetic grouped');assert.equal(await draft().inputValue(),'Synthetic unsubmitted draft');assert.deepEqual(await h.snapshot(),unsaved);await close();
 await draft().press('Shift+F10');assert.equal(await title().count(),0);await draft().press('Control+Enter');await h.until(data=>data.tasks.some(t=>t.title==='Synthetic unsubmitted draft'&&t.categoryId===category.id));
 h.check('New-task drafts survive opening/closing details, text-input context actions stay native, and the draft can still be submitted');
 await row('context-root').click();await p.keyboard.press('Control+Enter');await detail('Synthetic root edited');const updatedMemo='Synthetic changed memo https://example.org/edited';await p.getByRole('textbox',{name:'메모',exact:true}).fill(updatedMemo);await close();await h.until(data=>data.tasks.find(t=>t.id===task.id).notes.startsWith(updatedMemo));
 const durable=(await h.snapshot()).tasks.find(t=>t.id===task.id);assert.deepEqual({...durable,title:task.title,notes:task.notes,updatedAt:task.updatedAt},task);assert(durable.notes.includes('"id":"context-child"'));
 for(const theme of ['Zeus','Artemis']){await p.locator('.myth-identity').click();await p.getByRole('button',{name:theme+' 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await row('context-root').click({button:'right',position:{x:70,y:20}});await detail('Synthetic root edited');await p.screenshot({path:path.join(h.run,'context-'+theme+'.png')});await close();}
 h.check('Existing Ctrl+Enter/detail editing keeps checklist, project, schedule and deadline fields; both themes show the same panel');
 await history('completed');await row('context-completed').click({button:'right',position:{x:70,y:20}});await detail('Synthetic completed');await close();
 await history('trash');await row('context-archived').click({button:'right',position:{x:70,y:20}});await detail('Synthetic archived');assert(await title().isDisabled());assert(await p.getByRole('textbox',{name:'메모',exact:true}).isDisabled());await close();
 assert.deepEqual((await h.snapshot()).tasks.find(t=>t.id==='context-archived'),baseline.find(t=>t.id==='context-archived'));
 h.check('Completed and trash lists support inspection while archived task editing stays read-only');
 await h.close();p=await h.boot();await project().click();await row('context-root').click({button:'right',position:{x:70,y:20}});await detail('Synthetic root edited');assert.deepEqual((await h.snapshot()).tasks.find(t=>t.id===task.id),durable);assert.deepEqual(h.errors,[]);await close();await h.close();
 h.check('Edited details survive restart; no JavaScript errors and no actual user profile was opened');await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}try{await p?.evaluate(()=>{delete window.__SLATE_TEST_BRIDGE__;});}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
