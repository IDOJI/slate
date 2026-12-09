import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('delete-undo');
try{
 const p=await h.boot();await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 for(const title of ['A','B','C']){await p.keyboard.press('Control+n');await p.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(`${title} $7`);await p.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===title));await p.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
 const before=await h.snapshot(),row=name=>p.locator(`[data-task-id="${before.tasks.find(t=>t.title===name).id}"]`);
 await row('A').click();await p.keyboard.press('Control+k');await h.until(d=>!!d.tasks.find(t=>t.title==='A').completedAt);
 await row('B').click();await row('C').click({modifiers:['Shift']});await p.keyboard.press('Control+Backspace');await h.until(d=>d.tasks.filter(t=>['B','C'].includes(t.title)).every(t=>t.deletedAt));
 await p.keyboard.press('Control+z');const restored=await h.until(d=>d.tasks.filter(t=>['B','C'].includes(t.title)).every(t=>!t.deletedAt));assert(restored.tasks.find(t=>t.title==='A').completedAt);for(const title of ['B','C']){const a=restored.tasks.find(t=>t.title===title),b=before.tasks.find(t=>t.title===title);assert.deepEqual({...a,updatedAt:b.updatedAt},b);}h.check('Ctrl Z restores batch deletion without undoing earlier completion or altering task fields');
 await p.keyboard.press('Control+z');await h.until(d=>!d.tasks.find(t=>t.title==='A').completedAt);h.check('Next Ctrl Z undoes preceding completion');
 await row('B').click();await p.keyboard.press('Delete');await h.until(d=>d.tasks.find(t=>t.title==='B').deletedAt);await p.keyboard.press('Control+z');await h.until(d=>!d.tasks.find(t=>t.title==='B').deletedAt);h.check('Delete key deletion can also be undone');
 await row('C').click();await p.keyboard.press('Control+Enter');await p.locator('.detail-panel').getByRole('button',{name:'휴지통',exact:true}).click();await h.until(d=>d.tasks.find(t=>t.title==='C').deletedAt);await p.keyboard.press('Control+z');await h.until(d=>!d.tasks.find(t=>t.title==='C').deletedAt);h.check('Detail panel deletion can be undone');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
