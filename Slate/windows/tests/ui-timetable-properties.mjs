import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';
const h=await nativeHarness('timetable-properties');
try{
 const page=await h.boot();
 await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('Unplaced @오늘');await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title==='Unplaced'));
 await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();
 await page.getByRole('button',{name:'＋ 할 일',exact:true}).click();
 assert.match(await page.getByRole('dialog',{name:'시간 블록 만들기'}).innerText(),/09:00–09:30/);
 await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('Added via button');await page.keyboard.press('Control+Enter');
 const viaButton=(await h.until(d=>d.tasks.some(t=>t.title==='Added via button'))).tasks.find(t=>t.title==='Added via button');
 assert.equal(viaButton.scheduledStartMinute,540);assert.equal(viaButton.scheduledEndMinute,570);
 await page.getByRole('dialog',{name:'시간 블록 만들기'}).waitFor({state:'hidden'});
 await page.getByRole('button',{name:'08:00에 새 할 일',exact:true}).click();await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('Block');await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title==='Block'));await page.getByRole('dialog',{name:'시간 블록 만들기'}).waitFor({state:'hidden'});
 const created=(await h.snapshot()).tasks.find(t=>t.title==='Block');assert.equal(created.scheduledStartMinute,480);assert.equal(created.scheduledEndMinute,510);h.check('Clicking a time slot and the add button both save 30-minute blocks');
 const block=page.locator('.timetable-block').filter({hasText:'Block'});await block.click({button:'right'});await page.getByRole('textbox',{name:'할 일 제목 수정',exact:true}).waitFor();h.check('Right click block opens task properties');
 const before=(await h.snapshot()).tasks.find(t=>t.title==='Block');
 await page.getByRole('textbox',{name:'메모',exact:true}).fill('Saved via properties');await h.until(d=>d.tasks.find(t=>t.id===before.id).notes==='Saved via properties');
 await page.getByLabel('마감일',{exact:true}).fill('2026-12-31');await h.until(d=>d.tasks.find(t=>t.id===before.id).deadlineDate==='2026-12-31');
 const after=(await h.snapshot()).tasks.find(t=>t.id===before.id);assert.equal(after.scheduledStartMinute,before.scheduledStartMinute);assert.equal(after.scheduledEndMinute,before.scheduledEndMinute);h.check('Properties edits persist without moving the block');
 await page.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();await page.locator('.timetable-task-chip').filter({hasText:'Unplaced'}).click({button:'right'});assert.equal(await page.getByRole('textbox',{name:'할 일 제목 수정',exact:true}).inputValue(),'Unplaced');h.check('Unplaced task right click edits the correct task');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
