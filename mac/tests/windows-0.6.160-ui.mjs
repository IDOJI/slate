// Synthetic Mac bridge only; no installed app, account or real task data.
import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';
const h=await nativeHarness('windows-0.6.160-carry');let p;
const action=()=>p.getByRole('button',{name:/이전 시간대로 오늘 배치|배치 중…/});
try{
 p=await h.boot();
 const dates=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};return {today:key(0),yesterday:key(-1),tomorrow:key(1)};});
 const now=new Date().toISOString(),base={sortKey:'a0',createdAt:now,updatedAt:now,deletedAt:null};
 const category={...base,id:'port-work',name:'업무_합성'},other={...base,id:'port-study',name:'PhD'};
 const original={...base,id:'port-timed',categoryId:category.id,sectionId:null,title:'Synthetic timed carry',notes:'Exact memo\n<!-- checklist retained -->',scheduledDate:dates.yesterday,scheduledStartMinute:600,scheduledEndMinute:660,deadlineDate:dates.tomorrow,ddayEnabled:true,completedAt:null};
 const privateTask={...original,id:'port-other',categoryId:other.id,title:'Synthetic non-work carry'};
 await h.call('mutation',{changes:[{entity:'categories',value:category},{entity:'categories',value:other},{entity:'tasks',value:original},{entity:'tasks',value:privateTask}]});
 await h.close();p=await h.boot();await p.locator('[data-global-action=timetable]').click();
 await p.getByRole('group',{name:'시간표 표시 범위',exact:true}).getByRole('button',{name:'업무',exact:true}).click();
 assert.equal(await action().getAttribute('aria-keyshortcuts'),'Control+Shift+B Meta+Shift+B');
 assert((await action().getAttribute('title')).includes('⌘ ⇧ B'));
 assert.equal(await action().locator('span').innerText(),'1');
 await p.keyboard.press('Meta+[');assert(await p.locator('#timetable-task-panel').isHidden());assert(await action().isVisible());
 h.check('Mac carry action stays beside Current time with the task panel closed and shows Command-Shift-B');
 const before=(await h.snapshot()).tasks;
 await p.getByLabel('시간표 날짜',{exact:true}).focus();await p.keyboard.press('Meta+Shift+B');assert.deepEqual((await h.snapshot()).tasks,before);
 await p.locator('.timetable-jump-now').focus();
 for(const patch of [{repeat:true},{isComposing:true},{keyCode:229}])await p.evaluate(patch=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'B',code:'KeyB',metaKey:true,shiftKey:true,bubbles:true,cancelable:true,...patch})),patch);
 assert.deepEqual((await h.snapshot()).tasks,before);h.check('Mac shortcut respects text input, key repeat and IME guards');
 h.failNextMutation('Synthetic Mac carry failure');await action().click();await p.getByRole('alert').filter({hasText:'Synthetic Mac carry failure'}).waitFor();assert.deepEqual((await h.snapshot()).tasks,before);assert(await action().isEnabled());
 h.check('Failed Mac carry keeps dates, notes and retryable state intact');
 await p.locator('.timetable-jump-now').focus();await p.keyboard.press('Meta+Shift+B');
 const saved=(await h.until(data=>data.tasks.find(t=>t.id===original.id).scheduledDate===dates.today)).tasks.find(t=>t.id===original.id);
 assert.deepEqual({...saved,scheduledDate:original.scheduledDate,updatedAt:original.updatedAt},original);
 assert.deepEqual((await h.snapshot()).tasks.find(t=>t.id===privateTask.id),privateTask);assert(await action().isDisabled());
 h.check('Command-Shift-B moves only Work items, preserving exact times, memo, D-Day and IDs');
 await p.getByRole('button',{name:'설정',exact:true}).click();await p.getByRole('tab',{name:'단축키',exact:true}).click();
 const shortcut=p.locator('.shortcut-line').filter({hasText:'이전 시간대로 오늘 배치'});assert((await shortcut.innerText()).includes('⌘ + ⇧ + B'));
 await p.getByRole('button',{name:'설정 닫기',exact:true}).click();
 const durable=await h.snapshot();await h.close();p=await h.boot();assert.deepEqual(await h.snapshot(),durable);assert.deepEqual(h.errors,[]);
 h.check('Mac shortcut labels and saved carry-over survive restart');await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);throw error;}
