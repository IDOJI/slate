import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
import catalog from '../src/locales/ui.json' with {type:'json'};
process.env.SLATE_UI_RELEASE??='release-v0.6.142';
const h=await nativeHarness('project-legacy');
try{
 let p=await h.boot();p.setDefaultTimeout(30000);
 assert.equal((await h.call('metadata')).version,'0.6.142');
 const at=new Date().toISOString(),base={sortKey:'000000000000000000000000001000',createdAt:at,updatedAt:at,deletedAt:null},closed='legacy-closed',open='legacy-active',name='Closed Research';
 const project={...base,id:closed,name,sortKey:'~project-color-v1:teal|001'},active={...base,id:open,name:'Active Research',sortKey:'~project-color-v1:blue|002'},section={...base,id:'legacy-list',name:'Methods',categoryId:closed};
 const done={...base,id:'legacy-done',title:'Synthetic completed research',categoryId:closed,sectionId:section.id,notes:'Preserved memo\n\n<!-- slate-tags:v1 -->\n["Research"]\n\n<!-- slate-subtasks:v1 -->\n[{"id":"s","title":"Preserved step","completed":true}]',completedAt:at,scheduledDate:'2026-10-22',scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:'2026-10-22',ddayEnabled:true};
 const pending={...done,id:'legacy-pending',categoryId:open,sectionId:null,title:'Synthetic pending research',completedAt:null};
 await h.call('mutation',{clientCommandId:'legacy-ui-fixture',recordHistory:true,historyLabel:'할 일 만들기',changes:[{entity:'categories',value:project},{entity:'categories',value:active},{entity:'sections',value:section},{entity:'tasks',value:done},{entity:'tasks',value:pending}]});
 await h.close();p=await h.boot();p.setDefaultTimeout(30000);await p.setViewportSize({width:1280,height:850});
 const click=locator=>locator.click({noWaitAfter:true}),sideRow=id=>p.locator(`.project-sidebar-shell [data-category-id="${id}"]`);
 const manager=()=>p.locator('.organization-manager'),row=id=>manager().locator(`[data-managed-project-id="${id}"]`);
 const openManager=async()=>{await click(p.locator('[data-project-action=projects]'));await manager().waitFor();},closeManager=async()=>click(manager().locator('.dialog-heading button'));
 const legacyTab=async()=>click(manager().locator('.project-lifecycle-tabs [role=tab]').last());
 const initial=await h.snapshot(),initialPending=(await h.call('metadata')).pendingCount;
 await click(sideRow(open));await p.getByText(pending.title,{exact:true}).waitFor();await sideRow(open).click({button:'right',noWaitAfter:true});
 await click(p.locator('.category-context-menu').getByRole('menuitem',{name:'레거시로 보관',exact:true}));
 await h.until(data=>data.categories.find(c=>c.id===open).sortKey.startsWith('~project-legacy-v1:'));await sideRow(open).waitFor({state:'detached'});await p.locator('.time-table').waitFor();
 const firstArchive=await h.snapshot();assert.deepEqual(firstArchive.tasks,initial.tasks);assert.deepEqual(firstArchive.sections,initial.sections);assert.equal(firstArchive.tasks.find(t=>t.id===pending.id).completedAt,null);assert.equal(firstArchive.categories.find(c=>c.id===open).deletedAt,null);assert.equal((await h.call('metadata')).pendingCount,initialPending+1);
 h.check('Sidebar right-click archives an unfinished project immediately, hides it, returns to Time Table and preserves all child data; only one project row enters sync');
 await p.evaluate(()=>document.activeElement?.blur());await p.keyboard.press('Control+z');await sideRow(open).waitFor();assert.equal((await h.snapshot()).categories.find(c=>c.id===open).sortKey,active.sortKey);
 await p.keyboard.press('Control+Shift+z');await sideRow(open).waitFor({state:'detached'});assert.deepEqual((await h.snapshot()).tasks,initial.tasks);
 h.check('Undo and Redo restore/reapply unfinished project archiving without completing or changing any task');
 await openManager();assert((await manager().locator('.hint').first().innerText()).includes('언제든 복원'));
 await click(row(closed).getByRole('button',{name:'레거시로 보관',exact:true}));await row(closed).waitFor({state:'detached'});await closeManager();
 const archived=await h.snapshot();assert.deepEqual(archived.tasks,initial.tasks);assert.deepEqual(archived.sections,initial.sections);assert.equal(archived.categories.find(c=>c.id===closed).deletedAt,null);
 await click(p.locator('[data-project-action=find-project]'));const switcher=p.locator('.category-switcher');await switcher.getByRole('combobox',{name:'프로젝트 검색',exact:true}).fill('research');assert.equal(await switcher.getByRole('option').count(),0);await switcher.getByRole('combobox').press('Escape');
 await p.keyboard.press('Control+f');await p.locator('.search-field input').fill('research');assert.equal(await p.locator(`[data-task-id="${done.id}"], [data-task-id="${pending.id}"]`).count(),0);assert.equal(await p.locator('#search-category-'+closed+', #search-category-'+open).count(),0);await click(p.getByRole('button',{name:'검색 닫기',exact:true}));
 await p.keyboard.press('Control+n');const modal=p.locator('.time-draft-modal'),picker=modal.getByRole('combobox',{name:'프로젝트 검색',exact:true});await picker.fill(name);assert.equal(await p.locator('.organization-search-results').getByRole('option').count(),0);await picker.press('Escape');await modal.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('Blocked accidental task ##"Closed Research"');await modal.getByRole('combobox',{name:'새 할 일 제목',exact:true}).press('Control+Enter');await p.getByRole('status').filter({hasText:'같은 이름의 레거시 프로젝트'}).waitFor();assert.deepEqual((await h.snapshot()).tasks,initial.tasks);await click(p.getByRole('button',{name:'시간 블록 취소',exact:true}));
 h.check('Manager can archive completed projects too; both legacy projects disappear from normal search/jump/creation pickers and cannot receive accidental new tasks');
 await openManager();await legacyTab();await row(closed).waitFor();await row(open).waitFor();await click(row(closed).locator('summary'));await click(row(open).locator('summary'));
 assert((await row(closed).innerText()).includes(done.title));assert((await row(closed).innerText()).includes('Methods'));assert((await row(open).innerText()).includes(pending.title));assert((await row(open).innerText()).includes('완료 0/1'));await h.screenshot('legacy-manager-light');
 await click(row(open).getByRole('button',{name:'활동 기록',exact:true}));const history=()=>p.locator('.activity-history');await history().waitFor();await p.waitForFunction(()=>/\d/.test(document.querySelector('.activity-actions>span')?.textContent??''));await history().getByRole('combobox',{name:'기록 프로젝트',exact:true}).press('Escape');assert.equal(await history().getByRole('combobox',{name:'기록 프로젝트',exact:true}).inputValue(),active.name);assert((await history().innerText()).includes('프로젝트 레거시 전환'));await click(history().getByRole('button',{name:'텍스트 보기',exact:true}));assert((await history().getByRole('textbox',{name:'활동 기록 텍스트',exact:true}).inputValue()).includes(pending.title));await click(history().locator('.dialog-heading button'));
 h.check('Legacy manager retains unfinished/completed task inspection, group names, completion state and activity history/text access');
 await click(p.locator('.myth-identity'));await click(p.getByRole('button',{name:'Artemis 테마',exact:true}));await click(p.getByRole('button',{name:'설정 닫기',exact:true}));await openManager();await legacyTab();await p.setViewportSize({width:900,height:620});await h.screenshot('legacy-manager-dark-small');assert(await manager().evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;}));await closeManager();await p.setViewportSize({width:1280,height:850});
 for(const [language,index] of [['en',0],['ja',1],['zh-CN',2]]){
  await click(p.locator('.sidebar-settings'));await click(p.locator('.settings-tabs [role=tab]').first());await p.locator('#ui-language').selectOption(language);await click(p.getByRole('button',{name:catalog['설정 닫기'][index],exact:true}));await openManager();await legacyTab();
  assert.equal(await row(open).getByRole('button',{name:catalog['{0} 프로젝트 복원'][index].replace('{0}',active.name),exact:true}).count(),1);assert.equal(await manager().locator('.hint').first().innerText(),catalog['레거시로 보관하면 사이드바와 일반 검색에서 숨겨집니다. 할 일과 기록은 보존되며 언제든 복원할 수 있습니다.'][index]);await closeManager();
 }
 await click(p.locator('.sidebar-settings'));await click(p.locator('.settings-tabs [role=tab]').first());await p.locator('#ui-language').selectOption('ko');await click(p.getByRole('button',{name:'설정 닫기',exact:true}));
 h.check('Light/dark short-window layouts and legacy guidance/restoration controls work in English, Japanese and Simplified Chinese');
 await h.close();p=await h.boot();p.setDefaultTimeout(30000);assert.deepEqual(await h.snapshot(),archived);assert.equal(await sideRow(open).count(),0);assert.equal(await sideRow(closed).count(),0);
 await openManager();await legacyTab();
 for(const item of [active,project]){await click(row(item.id).getByRole('button',{name:item.name+' 프로젝트 복원',exact:true}));await row(item.id).waitFor({state:'detached'});assert.equal((await h.snapshot()).categories.find(c=>c.id===item.id).sortKey,item.sortKey);}
 await closeManager();await sideRow(open).waitFor();await sideRow(closed).waitFor();const restored=await h.snapshot();assert.deepEqual(restored.tasks,initial.tasks);assert.deepEqual(restored.sections,initial.sections);
 await p.keyboard.press('Control+n');const restoredPicker=p.locator('.time-draft-modal').getByRole('combobox',{name:'프로젝트 검색',exact:true});await restoredPicker.fill('active');await restoredPicker.press('Enter');assert.equal(await restoredPicker.inputValue(),active.name);await click(p.getByRole('button',{name:'시간 블록 취소',exact:true}));
 h.check('Restart preserves both hidden projects; restoring returns the original IDs/order/colors, tasks/groups and ordinary assignment access');
 await click(p.locator('.project-sidebar-toggle'));await sideRow(open).press('Shift+F10');await click(p.locator('.category-context-menu').getByRole('menuitem',{name:'레거시로 보관',exact:true}));await sideRow(open).waitFor({state:'detached'});assert.deepEqual((await h.snapshot()).tasks,initial.tasks);
 await click(p.locator('.project-sidebar-toggle'));await openManager();await legacyTab();await click(row(open).getByRole('button',{name:active.name+' 프로젝트 복원',exact:true}));await row(open).waitFor({state:'detached'});await closeManager();await sideRow(open).waitFor();
 assert.deepEqual((await h.snapshot()).tasks,initial.tasks);assert.deepEqual(h.errors,[]);await h.close();h.check('Compact sidebar also supports archive through Shift+F10 and restoration through the project manager');await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
