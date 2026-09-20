import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';
const h=await nativeHarness('current-time');
try{
 const page=await h.boot();await page.clock.install({time:new Date('2026-09-14T10:00:00+09:00')});
 await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();await page.getByLabel('시간표 날짜',{exact:true}).fill('2026-09-14');await page.getByRole('img',{name:'현재 시간 10:00',exact:true}).waitFor();const top=parseFloat(await page.locator('.timetable-now').evaluate(e=>e.style.top));h.check('Today shows current time at correct hour');
 await page.clock.fastForward(60000);await page.getByRole('img',{name:'현재 시간 10:01',exact:true}).waitFor();assert(parseFloat(await page.locator('.timetable-now').evaluate(e=>e.style.top))>top);h.check('Line advances automatically as time passes');
 assert.equal(await page.locator('.timetable-now').evaluate(e=>getComputedStyle(e).pointerEvents),'none');h.check('Line does not intercept clicks and drag');
 const color=await page.locator('.timetable-now').evaluate(e=>e.style.backgroundColor);await page.evaluate(old=>{const hex='#'+old.match(/\d+/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('');document.documentElement.style.setProperty('--surface','#101010');document.documentElement.style.setProperty('--accent',hex);},color);await page.waitForFunction(old=>document.querySelector('.timetable-now').style.backgroundColor!==old,color);h.check('Color updates for a contrasting dark palette');
 await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();assert.equal(await page.locator('.timetable-now').count(),0);h.check('Other dates do not show today time line');await page.clock.resume();assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
