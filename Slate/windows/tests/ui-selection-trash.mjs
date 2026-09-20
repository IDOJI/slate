import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.4.1-trash';
const h=await nativeHarness('selection-trash');
try{
 let page=await h.boot();const nav=name=>page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:new RegExp(`^${name}`)}).click();
 const row=title=>page.locator('.task-row').filter({has:page.locator('.task-text>span',{hasText:new RegExp(`^${title}$`)})});
 await nav('수집함');
 for(const title of ['A','B','C']){await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(title);await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===title));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
 await row('A').click();await page.keyboard.press('Shift+ArrowDown');await page.waitForFunction(()=>document.querySelectorAll('.task-row[aria-selected="true"]').length===2);
 await page.keyboard.press('Control+Backspace');await h.until(d=>d.tasks.filter(t=>['A','B'].includes(t.title)).every(t=>!!t.deletedAt));const d=await h.snapshot();assert.equal(d.tasks.length,3);assert.equal(d.tasks.find(t=>t.title==='C').deletedAt,null);h.check('Ctrl Backspace trashes selected tasks only without removing rows');
 await row('C').click();await page.keyboard.press('Enter');const edit=page.locator('[data-edit-task-id] input');await edit.fill('C text');await page.keyboard.press('Control+Backspace');assert.equal((await h.snapshot()).tasks.find(t=>t.title==='C').deletedAt,null);await page.keyboard.press('Escape');h.check('Text editing retains native Ctrl Backspace');
 await page.getByRole('button',{name:/^휴지통/}).first().click();await row('A').waitFor();await row('A').click();const stamp=(await h.snapshot()).tasks.find(t=>t.title==='A').deletedAt;await page.keyboard.press('Control+Backspace');assert.equal((await h.snapshot()).tasks.find(t=>t.title==='A').deletedAt,stamp);h.check('Shortcut in Trash cannot permanently delete');
 await page.getByRole('button',{name:'A 복원',exact:true}).click();await h.until(d=>!d.tasks.find(t=>t.title==='A').deletedAt);h.check('Trashed selection remains restorable');
 await h.close();page=await h.boot();const saved=await h.snapshot();assert.equal(saved.tasks.find(t=>t.title==='A').deletedAt,null);assert(saved.tasks.find(t=>t.title==='B').deletedAt);h.check('Trash and restore persist across restart');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
