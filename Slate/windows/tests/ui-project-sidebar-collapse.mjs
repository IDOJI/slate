import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
import catalog from '../src/locales/ui.json' with {type:'json'};

process.env.SLATE_UI_RELEASE??='release-v0.6.141';
const h=await nativeHarness('project-sidebar-collapse');
try{
 let p=await h.boot();p.setDefaultTimeout(30000);await p.setViewportSize({width:1600,height:900});
 assert.equal((await h.call('metadata')).version,'0.6.141');
 const side=()=>p.locator('.project-sidebar-shell'),toggle=()=>p.locator('.project-sidebar-toggle');
 const row=id=>side().locator(`[data-category-id="${id}"]`);
 const width=()=>side().evaluate(el=>Math.round(el.getBoundingClientRect().width));
 const expectCollapsed=async value=>{await p.waitForFunction(want=>document.querySelector('.project-sidebar-toggle')?.getAttribute('aria-expanded')===String(!want),value);assert.equal(await width(),value?64:312);};
 await toggle().click({noWaitAfter:true});assert.equal(await width(),64);
 await side().getByRole('button',{name:'프로젝트 추가',exact:true}).click({noWaitAfter:true});await p.getByRole('dialog',{name:'새 프로젝트',exact:true}).waitFor();await p.keyboard.press('Escape');
 assert.equal((await h.snapshot()).tasks.length,0);await toggle().click({noWaitAfter:true});
 h.check('Empty sidebar can collapse, create a project from its compact plus button and cancel without adding data');

 const stamp=new Date().toISOString(),base={createdAt:stamp,updatedAt:stamp,deletedAt:null},A='rail-a',B='rail-b';
 const projects=[{...base,id:A,name:'업무_분석',sortKey:'~project-color-v1:blue|001'},{...base,id:B,name:'업무_검토',sortKey:'~project-color-v1:blue|002'},...Array.from({length:30},(_,i)=>({...base,id:`rail-extra-${i}`,name:`Project ${i+1}`,sortKey:`~project-color-v1:teal|${String(i+3).padStart(3,'0')}`}))];
 const days=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};return [key(0),key(7)];});
 const tasks=[A,B].map((id,i)=>({...base,id:`${id}-task`,title:`Synthetic task ${i+1}`,categoryId:id,sectionId:null,sortKey:'001',notes:'Preserved synthetic memo',scheduledDate:days[0],scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null}));
 await h.call('mutation',{changes:[...projects.map(value=>({entity:'categories',value})),...tasks.map(value=>({entity:'tasks',value}))]});await h.close();p=await h.boot();p.setDefaultTimeout(30000);await p.setViewportSize({width:1600,height:900});
 const initial=await h.snapshot(),order=await side().locator('[data-category-id]').evaluateAll(nodes=>nodes.map(el=>el.dataset.categoryId));
 await p.getByRole('separator',{name:'사이드바 너비',exact:true}).focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');assert.equal(await width(),312);
 await p.getByLabel('시간표 날짜',{exact:true}).fill(days[1]);await p.evaluate(()=>document.activeElement?.blur());await p.locator('.timetable-scroll').evaluate(el=>{el.scrollTop=700;});

 const shortcut=()=>p.keyboard.press('Control+Slash');
 await p.getByLabel('시간표 날짜',{exact:true}).focus();await shortcut();assert.equal(await width(),312);assert.equal(await p.getByLabel('시간표 날짜',{exact:true}).inputValue(),days[1]);await p.evaluate(()=>document.activeElement?.blur());
 for(const patch of [{isComposing:true},{keyCode:229}]){await p.evaluate(patch=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'/',code:'Slash',ctrlKey:true,bubbles:true,cancelable:true,...patch})),patch);assert.equal(await width(),312);}
 for(const chord of ['Control+Shift+Slash','Control+Alt+Slash']){await p.keyboard.press(chord);assert.equal(await width(),312);}
 h.check('Ctrl+/ leaves date entry, IME and other modifier chords unchanged');

 const before=await p.locator('.workspace').evaluate(el=>el.getBoundingClientRect().width),scroll=await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop);
 await shortcut();await expectCollapsed(true);
 assert.equal(Math.round(await p.locator('.workspace').evaluate(el=>el.getBoundingClientRect().width)-before),248);
 assert.equal(await p.getByLabel('시간표 날짜',{exact:true}).inputValue(),days[1]);assert.equal(await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop),scroll);
 assert.equal(await p.getByRole('separator',{name:'사이드바 너비',exact:true}).count(),0);assert.equal(await p.evaluate(()=>localStorage.getItem('slate.sidebarWidth.v3')),'312');
 assert.deepEqual(await side().locator('[data-category-id]').evaluateAll(nodes=>nodes.map(el=>el.dataset.categoryId)),order);
 h.check('Collapse frees 248px of workspace, preserves date/scroll/order and retains the expanded custom width without a hidden resize focus target');
 assert.equal(await toggle().getAttribute('aria-keyshortcuts'),'Control+/');assert((await toggle().getAttribute('title')).includes('Ctrl + /'));
 await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'/',code:'Slash',ctrlKey:true,repeat:true,bubbles:true,cancelable:true})));await expectCollapsed(true);
 await shortcut();await expectCollapsed(false);await shortcut();await expectCollapsed(true);
 h.check('Ctrl+/ alternates compact/full sidebar like the mouse button, keeps the custom width and ignores held-key repeats');


 assert.equal(await row(A).locator('.project-abbreviation').innerText(),'분석');assert.equal(await row(B).locator('.project-abbreviation').innerText(),'검토');
 assert.equal(await row(A).locator('.category-dot').evaluate(el=>getComputedStyle(el).backgroundColor),await row(B).locator('.category-dot').evaluate(el=>getComputedStyle(el).backgroundColor));
 await row(A).scrollIntoViewIfNeeded();await row(A).hover();await p.getByRole('tooltip',{name:'업무_분석',exact:true}).waitFor();assert.match(await row(A).getAttribute('aria-label'),/업무_분석.*1/);
 await row(A).click({noWaitAfter:true});assert.equal(await row(A).getAttribute('aria-current'),'page');await p.getByText('Synthetic task 1',{exact:true}).waitFor();
 await row(A).press('Shift+F10');await p.locator('.category-context-menu').waitFor();await p.keyboard.press('Escape');
 await row(B).focus();await p.keyboard.press('Enter');assert.equal(await row(B).getAttribute('aria-current'),'page');await p.getByText('Synthetic task 2',{exact:true}).waitFor();await shortcut();await expectCollapsed(false);await shortcut();await expectCollapsed(true);assert.equal(await row(B).getAttribute('aria-current'),'page');
 const footer=await side().locator('.sidebar-bottom').boundingBox();await side().locator('.project-list').evaluate(el=>{el.scrollTop=el.scrollHeight;});assert.deepEqual(await side().locator('.sidebar-bottom').boundingBox(),footer);await row(B).scrollIntoViewIfNeeded();
 await p.mouse.move(400,200);await h.screenshot('collapsed-light');
 h.check('Compact abbreviations distinguish same-color projects; full-name hover/focus, counts, selection, context menus and independent list scrolling stay available');

 await side().locator('[data-project-action="find-project"]').click({noWaitAfter:true});await p.getByRole('dialog').waitFor();await p.keyboard.press('Escape');
 await side().locator('.sidebar-settings').click({noWaitAfter:true});await p.getByRole('tab',{name:'단축키',exact:true}).click({noWaitAfter:true});assert.equal(await p.locator('.shortcut-line').filter({hasText:'프로젝트 사이드바 열기 / 닫기'}).locator('kbd').innerText(),'Ctrl + /');await p.getByRole('button',{name:'설정 닫기',exact:true}).focus();await shortcut();await expectCollapsed(true);await p.getByRole('button',{name:'설정 닫기',exact:true}).click({noWaitAfter:true});
 await side().locator('.myth-identity').click({noWaitAfter:true});await p.getByRole('button',{name:'Artemis 테마',exact:true}).click({noWaitAfter:true});await p.getByRole('button',{name:'설정 닫기',exact:true}).click({noWaitAfter:true});await p.setViewportSize({width:760,height:760});
 for(const control of ['.project-sidebar-toggle','[data-project-action="find-project"]','.sidebar-settings','.myth-identity','.sidebar-state-light']){
  for(const el of await side().locator(control).all()){const rect=await el.boundingBox();assert(rect&&rect.x>=0&&rect.x+rect.width<=64&&rect.y>=0&&rect.y+rect.height<=760,control);}
 }
 await h.screenshot('collapsed-dark-narrow');assert.deepEqual(await h.snapshot(),initial);
 h.check('Search, settings, theme and both status indicators remain reachable inside the compact rail in light/dark and narrow windows');

 await h.close();p=await h.boot();p.setDefaultTimeout(30000);await p.setViewportSize({width:1360,height:900});await expectCollapsed(true);assert.deepEqual(await h.snapshot(),initial);
 await p.evaluate(()=>document.activeElement?.blur());await shortcut();await expectCollapsed(false);assert.equal(await row(B).locator('.category-name').isVisible(),true);assert.equal(await side().locator('[data-project-action="sort-name"]').isVisible(),true);assert.equal(await p.getByRole('separator',{name:'사이드바 너비',exact:true}).getAttribute('aria-valuenow'),'312');await h.screenshot('expanded-restored');
 await h.close();p=await h.boot();p.setDefaultTimeout(30000);await expectCollapsed(false);assert.deepEqual(await h.snapshot(),initial);
 h.check('Both compact and expanded states survive restart, expanded custom width returns and no project, task or sync data is changed');

 for(const [language,index] of [['en',0],['ja',1],['zh-CN',2]]){
  await side().locator('.sidebar-settings').click({noWaitAfter:true});await p.locator('#ui-language').selectOption(language);await p.getByRole('button',{name:catalog['설정 닫기'][index],exact:true}).click({noWaitAfter:true});
  assert.equal(await toggle().getAttribute('aria-label'),catalog['프로젝트 사이드바 접기'][index]);await toggle().click({noWaitAfter:true});assert.equal(await toggle().getAttribute('aria-label'),catalog['프로젝트 사이드바 펼치기'][index]);await toggle().press('Enter');await expectCollapsed(false);
 }
 assert.deepEqual(await h.snapshot(),initial);assert.deepEqual(h.errors,[]);await h.close();h.check('Collapse/expand labels and keyboard activation work in English, Japanese and Simplified Chinese');await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
