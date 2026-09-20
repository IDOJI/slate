import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('section-toggle');
try{
 const page=await h.boot();await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 await page.keyboard.press('Control+Shift+n');await page.getByLabel('섹션 이름',{exact:true}).fill('Study');await page.keyboard.press('Enter');await page.getByLabel('섹션 이름',{exact:true}).waitFor({state:'hidden'});
 const create=async name=>{await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(name);await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===name));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});};
 const row=name=>page.locator('.task-row').filter({has:page.locator('.task-text>span',{hasText:new RegExp(`^${name}$`)})});
 await create('A');const initial=await h.snapshot(),section=initial.sections.find(s=>s.name==='Study').id;assert.equal(initial.tasks.find(t=>t.title==='A').sectionId,section);h.check('Ctrl N uses selected section');
 await create('B');assert.equal((await h.snapshot()).tasks.find(t=>t.title==='B').sectionId,section);h.check('Ctrl N stays in selected task section');
 await page.keyboard.press('Control+k');await h.until(d=>!!d.tasks.find(t=>t.title==='B').completedAt);await row('B').waitFor({state:'hidden'});await page.keyboard.press('Control+k');await h.until(d=>!d.tasks.find(t=>t.title==='B').completedAt);await row('B').waitFor();h.check('Ctrl K toggles back even when completed task was hidden');
 await page.keyboard.press('Control+k');await h.until(d=>!!d.tasks.find(t=>t.title==='B').completedAt);await create('C');assert.equal((await h.snapshot()).tasks.find(t=>t.title==='C').sectionId,section);h.check('New task after hidden completion retains section');
 await row('C').click();await page.keyboard.press('Shift+ArrowDown');await page.keyboard.press('Control+k');await h.until(d=>d.tasks.filter(t=>['A','C'].includes(t.title)).every(t=>!!t.completedAt));await page.keyboard.press('Control+k');await h.until(d=>d.tasks.filter(t=>['A','C'].includes(t.title)).every(t=>!t.completedAt));h.check('Multiple selected tasks toggle together');
 await page.getByRole('button',{name:'테마 설정',exact:true}).click();await page.getByLabel('완료하면 취소선으로 남기기',{exact:true}).check();await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await row('B').click();await page.keyboard.press('Control+k');await h.until(d=>!d.tasks.find(t=>t.title==='B').completedAt);await page.keyboard.press('Control+k');await h.until(d=>!!d.tasks.find(t=>t.title==='B').completedAt);h.check('Completed visible task toggles in strike mode');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
