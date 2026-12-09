import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release-v0.6.13';
const h=await nativeHarness('subtasks');
try{
 let page=await h.boot();
 const inbox=()=>page.locator('[data-global-action=inbox]');
 await inbox().click();await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('운동 체크리스트');await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title==='운동 체크리스트'));
 await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});
 const open=async()=>{await page.locator('.task-row').filter({hasText:'운동 체크리스트'}).click();await page.keyboard.press('Control+Enter');await page.getByRole('textbox',{name:'새 하위 할 일',exact:true}).waitFor();};
 await open();await page.getByRole('textbox',{name:'메모',exact:true}).fill('기존 메모 유지');
 for(const title of ['몸풀기','달리기']){await page.getByRole('textbox',{name:'새 하위 할 일',exact:true}).fill(title);await page.getByRole('textbox',{name:'새 하위 할 일',exact:true}).press('Enter');}
 await page.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();await open();
 await page.getByRole('textbox',{name:'하위 할 일 1 제목',exact:true}).focus();assert.equal(await page.getByRole('textbox',{name:'하위 할 일 1 제목',exact:true}).evaluate(e=>e===document.activeElement),true);
 await page.keyboard.press('ArrowUp');await page.keyboard.press('Control+k');await h.until(d=>d.tasks.some(t=>t.notes.includes('"completed":true')));
 await page.keyboard.press('Control+k');await h.until(d=>d.tasks.every(t=>!t.notes.includes('"completed":true')));
 await page.keyboard.press('ArrowDown');assert.equal(await page.getByRole('textbox',{name:'하위 할 일 2 제목',exact:true}).evaluate(e=>e===document.activeElement),true);
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Control+k');await h.until(d=>d.tasks.some(t=>t.notes.includes('"title":"달리기","completed":true')));
 await page.keyboard.press('ArrowUp');await page.keyboard.press('Control+k');await h.until(d=>d.tasks.some(t=>t.notes.includes('"title":"몸풀기","completed":true')));h.check('Keyboard entry, arrow boundaries, Ctrl K toggle and independent parent completion');await page.getByRole('textbox',{name:'하위 할 일 2 제목',exact:true}).fill('달리기 30분');
 await h.until(d=>d.tasks.some(t=>t.notes.includes('달리기 30분')&&t.notes.includes('"completed":true')));
 let task=(await h.snapshot()).tasks.find(t=>t.title==='운동 체크리스트');assert.equal(task.completedAt,null);assert(task.notes.startsWith('기존 메모 유지'));h.check('Ctrl Enter checklist edits persist without completing parent or losing memo');
 await page.getByRole('button',{name:'하위 할 일 1 제거',exact:true}).click();await h.until(d=>!d.tasks.find(t=>t.id===task.id).notes.includes('몸풀기'));h.check('Removing one subtask preserves the other');
 await h.screenshot('subtasks');await h.close();page=await h.boot();await inbox().click();await open();assert.equal(await page.getByRole('textbox',{name:'하위 할 일 1 제목',exact:true}).inputValue(),'달리기 30분');assert.equal(await page.getByRole('textbox',{name:'메모',exact:true}).inputValue(),'기존 메모 유지');h.check('Subtasks and memo survive closing and reopening native app');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(error){await h.report(error);try{await h.close();}catch{}throw error;}
