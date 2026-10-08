import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release-v0.6.53';
const h=await nativeHarness('current-time');
try{
 const page=await h.boot();await page.addStyleTag({content:'button{transition:none!important}'});await page.clock.install({time:new Date('2026-09-14T10:00:00+09:00')});
 await page.emulateMedia({reducedMotion:'reduce'});const visible=()=>page.locator('.timetable-scroll').evaluate(e=>{const line=document.querySelector('.timetable-now'),scroll=e.getBoundingClientRect(),bounds=line.getBoundingClientRect();return bounds.top>=scroll.top&&bounds.bottom<=scroll.bottom;});
 await page.getByRole('button',{name:'카테고리 만들기',exact:true}).click();await page.getByLabel('카테고리 이름',{exact:true}).fill('진입 위치 검증');await page.locator('.dialog.compact').getByRole('button',{name:'저장',exact:true}).click();await page.getByRole('heading',{name:'진입 위치 검증',exact:true}).waitFor();
 const sidebarTable=page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/});await sidebarTable.click();await page.clock.fastForward(1000);assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-09-14');assert.equal(await visible(),true);h.check('Sidebar entry from a category opens today at the current hour');
 await page.locator('.timetable-scroll').evaluate(e=>e.scrollTop=0);await sidebarTable.click();await page.clock.fastForward(1000);assert.equal(await visible(),true);h.check('Clicking the sidebar again resets the current timetable scroll to now');
 await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await sidebarTable.click();await page.clock.fastForward(1000);assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-09-14');assert.equal(await visible(),true);h.check('Sidebar entry from another timetable date returns to today at the current hour');await page.getByLabel('시간표 날짜',{exact:true}).fill('2026-09-14');await page.getByRole('img',{name:'현재 시간 10:00',exact:true}).waitFor();const top=parseFloat(await page.locator('.timetable-now').evaluate(e=>e.style.top));h.check('Today shows current time at correct hour');
 await page.clock.fastForward(60000);await page.getByRole('img',{name:'현재 시간 10:01',exact:true}).waitFor();assert(parseFloat(await page.locator('.timetable-now').evaluate(e=>e.style.top))>top);h.check('Line advances automatically as time passes');
 assert.equal(await page.locator('.timetable-now').evaluate(e=>getComputedStyle(e).pointerEvents),'none');h.check('Line does not intercept clicks and drag');
 const color=await page.locator('.timetable-now').evaluate(e=>e.style.backgroundColor);await page.evaluate(old=>{const hex='#'+old.match(/\d+/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('');document.documentElement.style.setProperty('--surface','#101010');document.documentElement.style.setProperty('--accent',hex);},color);await page.waitForFunction(old=>document.querySelector('.timetable-now').style.backgroundColor!==old,color);h.check('Color updates for a contrasting dark palette');
 const jump=page.getByRole('button',{name:'◷ 현재 시간',exact:true});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('.timetable-scroll').evaluate(e=>e.scrollTop=0);await jump.click();await page.clock.fastForward(1000);

 assert.equal(await visible(),true);h.check('Current time button scrolls today current hour into view');
 await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();assert.equal(await page.locator('.timetable-now').count(),1);h.check('Future dates show the same current wall-clock time line');
 await page.locator('.timetable-scroll').evaluate(e=>e.scrollTop=0);await jump.click();await page.clock.fastForward(1000);assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-09-15');assert.equal(await visible(),true);
 h.check('Current time button keeps the future date and scrolls to the current hour');
 await page.getByLabel('시간표 날짜',{exact:true}).fill('2026-09-12');await page.getByRole('img',{name:'현재 시간 10:01',exact:true}).waitFor();await page.locator('.timetable-scroll').evaluate(e=>e.scrollTop=0);await jump.click();await page.clock.fastForward(1000);assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-09-12');assert.equal(await visible(),true);
 await page.clock.fastForward(60000);await page.getByRole('img',{name:'현재 시간 10:02',exact:true}).waitFor();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-09-12');h.check('Past dates also keep their date while jumping and the line keeps updating');
 const todayButton=page.locator('.timetable-date-controls').getByRole('button',{name:'오늘',exact:true});
 await page.locator('.timetable-scroll').evaluate(e=>e.scrollTop=0);await todayButton.click();await page.clock.fastForward(1000);assert.equal(await visible(),true);
 await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await todayButton.click();await page.clock.fastForward(1000);
 assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-09-14');assert.equal(await visible(),true);
 h.check('Today button scrolls to current time both from today and from another date');
 const contrast=await jump.evaluate(e=>{const rgb=c=>c.trim().startsWith('#')?[1,3,5].map(i=>parseInt(c.trim().slice(i,i+2),16)):c.match(/\d+/g).slice(0,3).map(Number),lum=c=>rgb(c).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0),ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05),style=getComputedStyle(e),background=lum(style.backgroundColor);return {surface:ratio(background,lum(getComputedStyle(document.documentElement).getPropertyValue('--surface'))),text:ratio(background,lum(style.color))};});
 assert.ok(contrast.surface>=3&&contrast.text>=4.5);h.check('Button adapts to dark themes with visible background and readable text contrast');
 const carry=page.getByRole('button',{name:'이전 미완료',exact:true}),unplaced=page.getByRole('button',{name:'오늘 미배치',exact:true});
 assert.equal(await unplaced.getAttribute('aria-pressed'),'true');assert.equal(await unplaced.evaluate(e=>getComputedStyle(e).backgroundColor),await jump.evaluate(e=>getComputedStyle(e).backgroundColor));
 await carry.click();assert.equal(await unplaced.getAttribute('aria-pressed'),'false');assert.equal(await carry.getAttribute('aria-pressed'),'true');assert.equal(await carry.evaluate(e=>getComputedStyle(e).backgroundColor),await jump.evaluate(e=>getComputedStyle(e).backgroundColor));
 await sidebarTable.click();await page.clock.fastForward(1000);assert.equal(await unplaced.getAttribute('aria-pressed'),'true');assert.equal(await visible(),true);h.check('Filters keep contrasting active colors and sidebar entry restores Today unplaced at the current time');
 await h.screenshot('current-time-button');await page.clock.resume();assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
