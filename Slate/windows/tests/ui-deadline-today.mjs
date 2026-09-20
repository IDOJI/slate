import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('deadline-today');
try{
 const page=await h.boot();await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 for(const title of ['A','B','C']){await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(`${title} @내일 $20`);await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===title));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
 const before=await h.snapshot(),today=await page.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const row=name=>page.locator('.task-row').filter({has:page.locator('.task-text>span',{hasText:new RegExp(`^${name}$`)})});
 await row('A').click();await page.keyboard.press('Shift+ArrowDown');await page.keyboard.press('Control+s');await h.until(d=>d.tasks.filter(t=>['A','B'].includes(t.title)).every(t=>t.deadlineDate===today));const after=await h.snapshot();
 for(const title of ['A','B']){const a=after.tasks.find(t=>t.title===title),b=before.tasks.find(t=>t.title===title);assert.deepEqual({...a,deadlineDate:b.deadlineDate,updatedAt:b.updatedAt},b);}h.check('Ctrl S changes selected deadlines only preserving other fields');
 assert.deepEqual(after.tasks.find(t=>t.title==='C'),before.tasks.find(t=>t.title==='C'));h.check('Unselected task is unchanged');
 await page.keyboard.press('Control+s');await page.waitForTimeout(150);assert.deepEqual((await h.snapshot()).tasks,after.tasks);h.check('Repeating same deadline is a no-op');
 await row('C').click();await page.keyboard.press('Enter');await page.keyboard.press('Control+s');assert.equal((await h.snapshot()).tasks.find(t=>t.title==='C').deadlineDate,before.tasks.find(t=>t.title==='C').deadlineDate);await page.keyboard.press('Escape');h.check('Typing does not trigger deadline shortcut');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
