import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.4.1';
const h=await nativeHarness('selection');let page;
const row=t=>page.locator('.task-row').filter({has:page.locator('.task-text>span',{hasText:new RegExp(`^${t}$`)})});
async function selected(names){await page.waitForFunction(n=>JSON.stringify([...document.querySelectorAll('.task-row[aria-selected="true"] .task-text>span')].map(e=>e.textContent))===JSON.stringify(n),names);}
async function create(text,title){await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(text);await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===title));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
try{
 page=await h.boot();await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 await create('A','A');await create('B','B');await create('C','C');
 await row('B').click();await page.keyboard.press('Shift+ArrowDown');await selected(['B','C']);h.check('Shift Down expands selection');
 await page.keyboard.press('Shift+ArrowUp');await selected(['B']);await page.keyboard.press('Shift+ArrowUp');await selected(['A','B']);h.check('Reverse shrinks then extends across anchor');
 await page.keyboard.press('Shift+ArrowUp');await selected(['A','B']);h.check('Selection clamps at boundary');
 await page.keyboard.press('Control+k');await h.until(d=>d.tasks.filter(t=>['A','B'].includes(t.title)).every(t=>!!t.completedAt));assert.equal(await page.getByRole('dialog').count(),0);h.check('Ctrl K completes all selected without category navigation');
 await page.keyboard.press('Control+z');await h.until(d=>!d.tasks.find(t=>t.title==='B').completedAt);await page.keyboard.press('Control+z');await h.until(d=>!d.tasks.find(t=>t.title==='A').completedAt);h.check('Completion undo restores bulk entries one at a time');
 await row('A').click();await page.keyboard.press('Enter');const input=page.getByRole('combobox',{name:'할 일 제목 수정',exact:true});
 // The inline editor owns keystrokes, including Ctrl K and selection arrows.
 const edit=page.locator('[data-edit-task-id] input');await edit.waitFor();await page.keyboard.press('Control+k');assert.equal((await h.snapshot()).tasks.find(t=>t.title==='A').completedAt,null);await page.keyboard.press('Escape');h.check('Typing does not complete a task');
 await row('C').click();await page.keyboard.press('Control+Shift+n');await page.getByRole('textbox',{name:'섹션 이름',exact:true}).fill('Section');await page.keyboard.press('Enter');await page.getByRole('textbox',{name:'섹션 이름',exact:true}).waitFor({state:'hidden'});
 await create('D','D');await row('C').click();await page.keyboard.press('Shift+ArrowDown');await selected(['C','D']);assert.equal(await page.locator('.section-selected').count(),0);h.check('Range crosses section headings selecting tasks only');
 await page.keyboard.press('ArrowUp');assert.equal(await page.locator('.task-row[aria-selected="true"]').count(),0);h.check('Plain arrow collapses range onto section heading');
 await create('Destination #Target','Destination');await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 await row('A').click();await page.keyboard.press('Shift+ArrowDown');await selected(['A','B']);await page.keyboard.press('Control+Shift+m');await page.getByRole('dialog',{name:'할 일 2개 이동'}).waitFor();await page.keyboard.press('Escape');await selected(['A','B']);h.check('Move cancellation preserves selection');
 await page.keyboard.press('Control+Shift+m');await page.getByRole('combobox',{name:'카테고리 검색'}).fill('Target');await page.keyboard.press('Enter');
 await h.until(d=>{const id=d.categories.find(c=>c.name==='Target').id;return d.tasks.filter(t=>['A','B'].includes(t.title)).every(t=>t.categoryId===id&&t.sectionId===null);});h.check('Ctrl Shift M moves the selected tasks');
 assert.equal((await h.snapshot()).tasks.find(t=>t.title==='C').categoryId,'inbox');h.check('Unselected task stays in place');
 await h.close();page=await h.boot();const d=await h.snapshot(),id=d.categories.find(c=>c.name==='Target').id;assert.deepEqual(d.tasks.filter(t=>t.categoryId===id).sort((a,b)=>a.sortKey.localeCompare(b.sortKey)).map(t=>t.title),['Destination','A','B']);h.check('Moved order survives restart');
 assert.deepEqual(h.errors,[]);await h.screenshot('selection-release');await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
