import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release-v0.6.39';
const h=await nativeHarness('calendar-back');
try{
 const page=await h.boot(),nav=name=>page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:new RegExp(`^${name}`)}).click();
 await nav('캘린더');await page.getByRole('button',{name:'다음 달',exact:true}).click();const month=await page.locator('.calendar-toolbar>strong').innerText();const cell=page.locator('.calendar-day:not(.outside)').nth(10),date=(await cell.getAttribute('aria-label')).slice(0,10);
 await cell.dblclick();await page.getByRole('button',{name:'캘린더로 돌아가기',exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),date);h.check('Calendar entry exposes back button');
 await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await page.keyboard.press('Alt+ArrowLeft');await page.locator('.calendar').waitFor();assert.equal(await page.locator('.calendar-toolbar>strong').innerText(),month);assert((await page.locator('.calendar-day[aria-pressed="true"]').getAttribute('aria-label')).startsWith(date));h.check('Alt+Left restores original month and selected day even after timetable date change');
 const changedDate=await page.evaluate(day=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+1);return d.toISOString().slice(0,10);},date);
 const cdp=await page.context().newCDPSession(page);
 const side=async(button)=>{await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',x:650,y:130,button,buttons:button==='back'?8:16,clickCount:1});await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:650,y:130,button,buttons:0,clickCount:1});};
 await side('forward');await page.getByLabel('시간표 날짜',{exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),changedDate);
 await side('back');await page.locator('.calendar').waitFor();assert.equal(await page.locator('.calendar-toolbar>strong').innerText(),month);
 await side('forward');await page.getByLabel('시간표 날짜',{exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),changedDate);
 await page.keyboard.press('Alt+ArrowLeft');await page.locator('.calendar').waitFor();await page.keyboard.press('Alt+ArrowRight');await page.getByLabel('시간표 날짜',{exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),changedDate);
 await side('back');await page.locator('.calendar').waitFor();h.check('Physical side-button events and Alt arrows preserve round-trip calendar/timetable history');
 const outside=page.locator('.calendar-day.outside').first(),other=(await outside.getAttribute('aria-label')).slice(0,10);await outside.dblclick();await page.getByRole('button',{name:'캘린더로 돌아가기',exact:true}).click();assert.equal(await page.locator('.calendar-toolbar>strong').innerText(),month);assert((await page.locator('.calendar-day[aria-pressed="true"]').getAttribute('aria-label')).startsWith(other));h.check('Adjacent month cell returns to original calendar grid');
 await nav('Time Table');assert.equal(await page.getByRole('button',{name:'캘린더로 돌아가기',exact:true}).count(),0);await page.keyboard.press('Alt+ArrowLeft');assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).count(),1);await side('forward');assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).count(),1);h.check('Direct timetable navigation does not retain stale back destination');await page.getByRole('button',{name:'단축키 설정',exact:true}).click();await page.getByText('Alt + ← / 마우스 뒤로',{exact:true}).waitFor();h.check('Settings lists the calendar back shortcut');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
