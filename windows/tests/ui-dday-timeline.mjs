import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';
const h=await nativeHarness('dday-timeline');
try{
 const page=await h.boot();await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^D-Day/}).click();
 for(const [name,date] of [['Today','$0'],['Soon','$7'],['Later','$30'],['Past','$20260901']]){
 await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(`${name} ${date}`);await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===name));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
 assert.equal(await page.getByRole('button',{name:'목록',exact:true}).count(),0);assert.equal(await page.getByRole('tab',{name:'타임라인',exact:true}).getAttribute('aria-selected'),'true');assert.deepEqual(await page.locator('.dday-view-tabs').getByRole('tab').allTextContents(),['타임라인','프로젝트 마감일','캘린더']);assert.equal(await page.locator('.timeline-entry').count(),4);h.check('D-Day opens in timeline with separate project deadline and calendar tabs');
 await page.getByRole('img',{name:/Soon: .*7일 남음/}).waitFor();await page.getByRole('img',{name:/Today: .*오늘 D-Day/}).waitFor();assert.equal(await page.locator('.timeline-entry.past').count(),1);h.check('Timeline shows past today and future with relative days');
 const widths=await page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('.timeline-entry')].map(e=>[e.querySelector('.task-text>span').textContent,parseFloat(e.querySelector('.timeline-span').style.width)])));
 assert(Math.abs(widths.Later/widths.Soon-30/7)<0.001);assert.equal(widths.Today,0);h.check('All timeline distances use the same linear day scale');
 await page.locator('.timeline-entry').filter({hasText:'Soon'}).locator('.task-row').click();await page.keyboard.press('Control+Enter');await page.getByRole('textbox',{name:'할 일 제목 수정',exact:true}).waitFor();assert.equal(await page.getByRole('textbox',{name:'할 일 제목 수정',exact:true}).inputValue(),'Soon');await page.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();h.check('Timeline items retain task detail keyboard editing');
 await page.keyboard.press('Control+f');await page.getByLabel('할 일 검색',{exact:true}).fill('Later');await page.waitForFunction(()=>document.querySelectorAll('.timeline-entry').length===1);h.check('Timeline supports filtering');await page.keyboard.press('Escape');
 await h.screenshot('dday-timeline');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
