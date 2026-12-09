import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release-v0.6.14';
const h=await nativeHarness('calendar-drag');
try{
 let page=await h.boot();
 const calendar=()=>page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^캘린더/}).click();
 await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('날짜 이동 검증 @오늘 $0');await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title==='날짜 이동 검증'));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});
 await calendar();await page.evaluate(()=>{document.documentElement.style.zoom='0.55';});const original=(await h.snapshot()).tasks.find(t=>t.title==='날짜 이동 검증');
 const target=page.locator('.calendar-day:not(.outside)').filter({hasNot:page.locator('.calendar-event-label')}).first(),day=(await target.getAttribute('aria-label')).slice(0,10);
 await page.locator(`[data-task-id="${original.id}"][data-date-kind="scheduled"]`).dragTo(target);
 await h.until(d=>d.tasks.find(t=>t.id===original.id).scheduledDate===day);
 let task=(await h.snapshot()).tasks.find(t=>t.id===original.id);assert.deepEqual({...task,scheduledDate:original.scheduledDate,updatedAt:original.updatedAt},original);h.check('Scheduled drag changes only scheduled date');
 const outside=page.locator('.calendar-day.outside').first(),other=(await outside.getAttribute('aria-label')).slice(0,10);
 await page.locator(`[data-task-id="${original.id}"][data-date-kind="deadline"]`).dragTo(outside);await h.until(d=>d.tasks.find(t=>t.id===original.id).deadlineDate===other);
 const moved=(await h.snapshot()).tasks.find(t=>t.id===original.id);assert.deepEqual({...moved,deadlineDate:task.deadlineDate,updatedAt:task.updatedAt},task);h.check('Deadline drag supports adjacent month and preserves D-Day and scheduled date');
 await page.locator(`[data-calendar-day="${day}"]`).dblclick();await page.getByRole('heading',{name:'Time Table',exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),day);h.check('Date double click still opens timetable');
 await h.close();page=await h.boot();assert.deepEqual((await h.snapshot()).tasks.find(t=>t.id===original.id),moved);h.check('Moved dates survive restart');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.screenshot('failure');await h.report(e);try{await h.close();}catch{}throw e;}
