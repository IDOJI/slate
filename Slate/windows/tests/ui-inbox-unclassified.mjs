import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
import catalog from '../src/locales/ui.json' with {type:'json'};

process.env.SLATE_UI_RELEASE??='release-v0.6.118';
const h=await nativeHarness('inbox-unclassified');
try{
 let p=await h.boot();
 const now=new Date().toISOString(),base={createdAt:now,updatedAt:now,deletedAt:null,sortKey:'000000000000000000000000001000'};
 const categories=[{...base,id:'triage-research',name:'Research'},{...base,id:'triage-personal',name:'Personal'}];
 const section={...base,id:'triage-section',categoryId:'inbox',name:'Captured notes'},deletedSection={...base,id:'triage-deleted-section',categoryId:'inbox',name:'Archived notes',deletedAt:now};
 const taskBase={...base,categoryId:'inbox',sectionId:null,notes:'Synthetic memo\n\n<!-- slate-tags:v1 -->\n["Review"]\n\n<!-- slate-subtasks:v1 -->\n[{"id":"step","title":"Synthetic step","completed":false}]',completedAt:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false};
 const tasks=[
  {...taskBase,id:'triage-a',title:'Alpha capture'},
  {...taskBase,id:'triage-b',title:'Beta capture',sectionId:section.id,scheduledDate:'2026-09-28',scheduledStartMinute:600,scheduledEndMinute:645,deadlineDate:'2026-10-30',ddayEnabled:true},
  {...taskBase,id:'triage-c',title:'Gamma capture',scheduledDate:'2026-12-01',scheduledStartMinute:900,scheduledEndMinute:930},
  {...taskBase,id:'triage-d',title:'Delta capture',sectionId:section.id,deadlineDate:'2026-09-20'},
  {...taskBase,id:'triage-e',title:'Epsilon capture'},
  {...taskBase,id:'triage-done',title:'Completed capture',completedAt:now},
  {...taskBase,id:'triage-deleted',title:'Deleted capture',deletedAt:now},
  {...taskBase,id:'triage-orphan',title:'Archived parent capture',sectionId:deletedSection.id,deletedAt:now},
  {...taskBase,id:'triage-categorized',title:'Already categorized',categoryId:categories[0].id}
 ];
 await h.call('mutation',{changes:[...categories.map(value=>({entity:'categories',value})),...[section,deletedSection].map(value=>({entity:'sections',value})),...tasks.map(value=>({entity:'tasks',value}))]});
 await h.call('settings.set',{key:'ui.completedDisplay',value:'strike'});
 await h.close();p=await h.boot();
 const nav=async()=>p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 const row=id=>p.locator(`[data-task-id="${id}"]`),panel=()=>p.locator('#inbox-unclassified-panel'),target=id=>p.locator(`[data-inbox-category-id="${id}"]`);
 const unchanged=(after,before)=>assert.deepEqual({...after,categoryId:before.categoryId,sectionId:before.sectionId,sortKey:before.sortKey,updatedAt:before.updatedAt},before);
 await nav();await p.getByRole('tab',{name:'목록',exact:true}).waitFor();
 assert.equal(await p.getByRole('tab',{name:'목록',exact:true}).getAttribute('aria-selected'),'true');
 await p.getByRole('button',{name:'Captured notes 섹션 접기',exact:true}).click();
 await p.getByRole('tab',{name:/^미분류/}).click();await panel().waitFor();
 assert.deepEqual(new Set(await panel().locator('[data-task-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.taskId))),new Set(tasks.slice(0,5).map(t=>t.id)));
 assert.equal(await panel().locator('.group-heading,.section-add').count(),0);
 assert.equal(await target(categories[0].id).count(),1);assert.equal(await target(categories[1].id).count(),1);
 await h.screenshot('unclassified-light');
 h.check('Unassigned flattens unfinished Inbox items across collapsed sections and all dates; completed, deleted, archived-parent and categorized items stay out even in strike mode');

 await row('triage-b').dragTo(target(categories[0].id),{sourcePosition:{x:70,y:20}});
 const single=(await h.until(data=>data.tasks.find(t=>t.id==='triage-b').categoryId===categories[0].id)).tasks.find(t=>t.id==='triage-b');
 assert.equal(single.sectionId,null);unchanged(single,tasks[1]);await row('triage-b').waitFor({state:'detached'});await panel().waitFor();
 assert.equal(await p.getByRole('tab',{name:/^미분류/}).getAttribute('aria-selected'),'true');
 h.check('Dropping a sectioned task onto an adjacent category clears only its old section and retains dates, duration, D-Day, memo, checklist and tags while keeping the queue open');

 await row('triage-a').click();await row('triage-c').click({modifiers:['Shift']});
 assert.equal(await panel().locator('.task-row[aria-selected=true]').count(),2);
 await row('triage-a').dragTo(target(categories[1].id),{sourcePosition:{x:70,y:20}});
 const multiple=await h.until(data=>['triage-a','triage-c'].every(id=>data.tasks.find(t=>t.id===id).categoryId===categories[1].id));
 for(const id of ['triage-a','triage-c']){unchanged(multiple.tasks.find(t=>t.id===id),tasks.find(t=>t.id===id));await row(id).waitFor({state:'detached'});}
 h.check('Shift selection and native drag assign multiple tasks together and immediately remove them from Unassigned');

 await row('triage-e').click();const assign=target(categories[0].id).getByRole('button');await assign.focus();await p.keyboard.press('Enter');
 await h.until(data=>data.tasks.find(t=>t.id==='triage-e').categoryId===categories[0].id);await row('triage-e').waitFor({state:'detached'});
 await row('triage-d').dragTo(p.locator(`[data-category-id="${categories[0].id}"]`),{sourcePosition:{x:70,y:20}});
 const allMoved=await h.until(data=>data.tasks.find(t=>t.id==='triage-d').categoryId===categories[0].id);
 unchanged(allMoved.tasks.find(t=>t.id==='triage-d'),tasks[3]);
 await panel().getByText('미분류 할 일이 없습니다.',{exact:true}).waitFor();
 assert.equal(await panel().locator('[data-task-id]').count(),0);
 assert.equal(await p.locator('.empty-state').count(),0);
 for(const before of tasks.slice(5)){const after=allMoved.tasks.find(t=>t.id===before.id);if(before.id==='triage-categorized')unchanged(after,before);else assert.deepEqual(after,before);}
 assert.deepEqual(allMoved.sections.find(s=>s.id===section.id),section);
 h.check('Selection plus Enter on a category is available without dragging; sidebar drops also keep Unassigned open, and archived/completed/unrelated content and Inbox sections remain intact');

 await p.keyboard.press('Control+n');const draft=p.getByRole('combobox',{name:'새 할 일 제목',exact:true});await draft.waitFor();
 await draft.fill('Synthetic new capture');assert.equal(await p.getByRole('tab',{name:'목록',exact:true}).isDisabled(),true);
 await draft.press('Enter');await h.until(data=>data.tasks.some(t=>t.title==='Synthetic new capture'&&t.categoryId==='inbox'&&t.sectionId===null));
 const created=(await h.snapshot()).tasks.find(t=>t.title==='Synthetic new capture');await row(created.id).waitFor();
 await row(created.id).dblclick();const edit=p.getByRole('combobox',{name:'할 일 바로 수정',exact:true});await edit.fill('Edited synthetic capture');
 await p.getByRole('tab',{name:'목록',exact:true}).click();
 await h.until(data=>data.tasks.find(t=>t.id===created.id).title==='Edited synthetic capture');await p.locator('#inbox-list-panel').waitFor();
 assert.equal(await p.getByRole('button',{name:'Captured notes 섹션 펼치기',exact:true}).count(),1);
 await p.getByRole('tab',{name:/^미분류/}).click();await row(created.id).waitFor();
 h.check('New tasks appear in Unassigned, tabs protect an unfinished draft, inline edits save when switching tabs and ordinary Inbox sections keep their folded state');

 await p.locator('.myth-identity').click();await p.getByRole('button',{name:'Artemis 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('unclassified-dark');
 await p.setViewportSize({width:760,height:760});await h.screenshot('unclassified-narrow');
 assert(await panel().evaluate(element=>{const r=element.getBoundingClientRect();return r.width>200&&r.right<=innerWidth+1;}));await p.setViewportSize({width:1342,height:850});
 for(const [language,index] of [['en',0],['ja',1],['zh-CN',2]]){
  await p.locator('.sidebar-settings').click();await p.locator('#ui-language').selectOption(language);await p.locator('.settings-dialog .dialog-heading button').click();
  await p.getByRole('tablist',{name:catalog['수집함 보기'][index],exact:true}).waitFor();
  assert.equal(await target(categories[0].id).getByRole('button',{name:catalog['선택한 할 일을 {0}에 분류'][index].replace('{0}',categories[0].name),exact:true}).count(),1);
 }
 const saved=await h.snapshot();assert.deepEqual(h.errors,[]);await h.close();p=await h.boot();assert.deepEqual(await h.snapshot(),saved);await h.close();
 h.check('Light/dark and narrow layouts plus three translations work; all category assignments and original data survive restart');
 await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
