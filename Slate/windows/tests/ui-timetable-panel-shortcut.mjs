import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';

process.env.SLATE_UI_RELEASE??='release-v0.6.139';
const h=await nativeHarness('timetable-panel-shortcut');
try{
 let p=await h.boot();p.setDefaultTimeout(30000);
 assert.equal((await h.call('metadata')).version,'0.6.139');
 const days=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};return [key(0),key(-1),key(7)];});
 const stamp=new Date().toISOString();
 const tasks=days.map((day,index)=>({id:`panel-task-${index}`,title:`Panel test ${index}`,notes:'Synthetic memo',categoryId:'inbox',sectionId:null,sortKey:`00${index}`,scheduledDate:day,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:stamp,updatedAt:stamp}));
 await h.call('mutation',{changes:tasks.map(value=>({entity:'tasks',value}))});await h.close();p=await h.boot();p.setDefaultTimeout(30000);
 const original=(await h.snapshot()).tasks;
 const toggle=()=>p.locator('.timetable-toggle-list');
 const expanded=()=>toggle().getAttribute('aria-expanded');
 const expectPanel=async value=>{await p.waitForFunction(want=>document.querySelector('.timetable-toggle-list')?.getAttribute('aria-expanded')===String(want),value);assert.equal(await p.locator('#timetable-task-panel').isVisible(),value);};
 const blur=()=>p.evaluate(()=>document.activeElement?.blur());
 const reveal=()=>p.keyboard.press('Alt+BracketLeft');
 const collapse=async()=>{await toggle().click({noWaitAfter:true});await expectPanel(false);};
 // Wait for startup's current-time scroll, then use a deliberately different hour.
 await p.waitForTimeout(700);
 await p.locator('.timetable-scroll').evaluate(el=>{el.scrollTop=600;});
 const scroll=await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop);
 await collapse();assert.equal(await toggle().getAttribute('aria-keyshortcuts'),'Alt+[');assert.match(await toggle().getAttribute('title'),/Alt \+ \[/);
 await reveal();await expectPanel(true);assert.equal(await toggle().getAttribute('aria-keyshortcuts'),'Alt+[');assert.match(await toggle().getAttribute('title'),/Alt \+ \[/);
 await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'[',code:'BracketLeft',altKey:true,repeat:true,bubbles:true,cancelable:true})));await expectPanel(true);
 await reveal();await expectPanel(false);await reveal();await expectPanel(true);
 assert.equal(await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop),scroll);
 assert.equal(await p.getByLabel('시간표 날짜',{exact:true}).inputValue(),days[0]);
 assert.equal(await p.locator('.timetable-list-filter button').first().getAttribute('aria-pressed'),'true');
 await p.waitForFunction(()=>localStorage.getItem('slate.timetable.listCollapsed')==='false');
 h.check('Alt+[ opens and closes the panel on each press, ignores held-key repeats and preserves date, scroll and the unplaced filter');
 const cycle=()=>p.keyboard.press('Control+Tab');
 const activeFilter=()=>p.locator('.timetable-list-filter [aria-pressed="true"]');
 await cycle();await p.waitForFunction(()=>document.querySelector('.timetable-list-filter button:last-child')?.getAttribute('aria-pressed')==='true');
 assert.equal(await activeFilter().innerText(),'이전 미완료');assert.deepEqual(await p.locator('.timetable-task-chip strong').allTextContents(),['Panel test 1']);
 await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-pressed')==='true');
 await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',code:'Tab',ctrlKey:true,repeat:true,bubbles:true,cancelable:true})));
 assert.equal(await activeFilter().innerText(),'이전 미완료');
 await cycle();await p.waitForFunction(()=>document.querySelector('.timetable-list-filter button:first-child')?.getAttribute('aria-pressed')==='true');
 assert.deepEqual(await p.locator('.timetable-task-chip strong').allTextContents(),['Panel test 0']);
 assert.equal(await p.getByLabel('시간표 날짜',{exact:true}).inputValue(),days[0]);
 assert.equal(await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop),scroll);
 assert.equal(await p.locator('.timetable-list-filter').getAttribute('aria-keyshortcuts'),'Control+Tab');
 h.check('Ctrl+Tab cycles Today unplaced and Previous incomplete once per press, follows focus and preserves current-day scroll');


 await p.getByRole('button',{name:'이전 미완료',exact:true}).click({noWaitAfter:true});await collapse();await reveal();await expectPanel(true);
 assert.equal(await p.getByRole('button',{name:'이전 미완료',exact:true}).getAttribute('aria-pressed'),'true');
 assert.deepEqual(await p.locator('.timetable-task-chip strong').allTextContents(),['Panel test 1']);
 await p.locator('.timetable-list-filter button').first().click({noWaitAfter:true});
 await p.getByLabel('시간표 날짜',{exact:true}).fill(days[2]);await blur();await collapse();await reveal();await expectPanel(true);
 assert.equal(await p.getByLabel('시간표 날짜',{exact:true}).inputValue(),days[2]);
 assert.deepEqual(await p.locator('.timetable-task-chip strong').allTextContents(),['Panel test 2']);
 h.check('Panel toggling preserves Previous incomplete and a different viewed date, including its unplaced task contents');
 await cycle();
 await p.waitForFunction(today=>document.querySelector('.timetable-date-input')?.value===today,days[0]);
 assert.equal(await activeFilter().innerText(),'이전 미완료');assert.deepEqual(await p.locator('.timetable-task-chip strong').allTextContents(),['Panel test 1']);
 await cycle();await p.waitForFunction(()=>document.querySelector('.timetable-list-filter button:first-child')?.getAttribute('aria-pressed')==='true');
 assert.equal(await activeFilter().innerText(),'오늘 미배치');
 h.check('Keyboard Previous incomplete matches the mouse action from another date and switches back to Today unplaced');


 await collapse();await cycle();assert.equal(await activeFilter().innerText(),'오늘 미배치');await p.getByLabel('시간표 날짜',{exact:true}).focus();await reveal();assert.equal(await expanded(),'false');await blur();
 for(const chord of ['Control+Alt+BracketLeft','Shift+Alt+BracketLeft','Alt+BracketRight']){await p.keyboard.press(chord);assert.equal(await expanded(),'false');}
 for(const patch of [{isComposing:true},{keyCode:229},{repeat:true}]){
  await p.evaluate(patch=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'[',code:'BracketLeft',altKey:true,bubbles:true,cancelable:true,...patch})),patch);
  assert.equal(await expanded(),'false');
 }
 await p.locator('.sidebar-settings').click({noWaitAfter:true});await p.locator('.settings-dialog').waitFor();
 await p.getByRole('tab',{name:'단축키',exact:true}).click({noWaitAfter:true});
 assert.equal(await p.locator('.shortcut-line').filter({hasText:'타임테이블의 왼쪽 할 일 패널 열기 / 닫기'}).locator('kbd').innerText(),'Alt + [');
 assert.equal(await p.locator('.shortcut-line').filter({hasText:'열린 할 일 패널에서 미배치 / 이전 미완료 전환'}).locator('kbd').innerText(),'Ctrl + Tab');
 await p.locator('.settings-dialog .dialog-heading button').focus();await reveal();assert.equal(await expanded(),'false');
 await p.locator('.settings-dialog .dialog-heading button').click({noWaitAfter:true});
 await reveal();await expectPanel(true);
 h.check('Input, IME, AltGr, other chords, held-key repeats and settings dialogs do not trigger reveal; Settings lists Alt+[');
 await p.getByLabel('시간표 날짜',{exact:true}).focus();await cycle();assert.equal(await activeFilter().innerText(),'오늘 미배치');await blur();
 for(const patch of [{isComposing:true},{keyCode:229}]){await p.evaluate(patch=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',code:'Tab',ctrlKey:true,bubbles:true,cancelable:true,...patch})),patch);assert.equal(await activeFilter().innerText(),'오늘 미배치');}
 await p.locator('.sidebar-settings').click({noWaitAfter:true});await p.locator('.settings-dialog .dialog-heading button').focus();await cycle();assert.equal(await activeFilter().innerText(),'오늘 미배치');await p.locator('.settings-dialog .dialog-heading button').click({noWaitAfter:true});
 h.check('Ctrl+Tab leaves collapsed panels, input fields, IME and modal dialogs unchanged and is listed in Settings');


 await collapse();await p.locator('[data-global-action="today"]').click({noWaitAfter:true});await blur();await reveal();await cycle();
 assert.equal(await p.locator('.time-table').count(),0);
 assert.equal(await p.evaluate(()=>localStorage.getItem('slate.timetable.listCollapsed')),'true');
 await p.locator('[data-global-action="timetable"]').click({noWaitAfter:true});await expectPanel(false);await reveal();await expectPanel(true);
 assert.deepEqual((await h.snapshot()).tasks,original);
 await h.screenshot('panel-revealed');await h.close();p=await h.boot();p.setDefaultTimeout(30000);await expectPanel(true);
 assert.deepEqual((await h.snapshot()).tasks,original);await reveal();await expectPanel(false);await h.close();p=await h.boot();p.setDefaultTimeout(30000);await expectPanel(false);await reveal();await expectPanel(true);
 assert.deepEqual((await h.snapshot()).tasks,original);assert.deepEqual(h.errors,[]);
 h.check('Other screens keep their view, mouse and keyboard toggles agree, both open and closed states survive restart and all task data stays unchanged');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
