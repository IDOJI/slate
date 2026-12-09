import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';
const h=await nativeHarness('calendar-open');
try{
 const page=await h.boot();
 const calendar=()=>page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^캘린더/}).click();
 await calendar();const cell=page.locator('.calendar-day:not(.outside)').nth(7),date=(await cell.getAttribute('aria-label')).slice(0,10);
 await cell.click();assert.equal(await cell.getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.month-calendar').count(),1);h.check('Single click selects date and keeps calendar');
 await cell.dblclick();await page.getByRole('heading',{name:'Time Table',exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),date);h.check('Double click opens the exact date timetable');
 await calendar();const outside=page.locator('.calendar-day.outside').first(),other=(await outside.getAttribute('aria-label')).slice(0,10);await outside.dblclick();await page.getByRole('heading',{name:'Time Table',exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),other);h.check('Adjacent month date opens its own timetable');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
