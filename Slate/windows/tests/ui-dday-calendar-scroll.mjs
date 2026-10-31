import assert from 'node:assert/strict';
import path from 'node:path';
import {nativeHarness} from './native-ui-harness.mjs';

process.env.SLATE_UI_RELEASE??='release-v0.6.143';
const h=await nativeHarness('dday-calendar-scroll');
let p;
const stamp='2026-10-27T00:00:00Z';
const boot=async()=>{
 p=await h.boot();await p.clock.install({time:new Date('2026-10-27T12:00:00+09:00')});await p.reload();await p.locator('.sidebar').waitFor();
 await p.evaluate(()=>{window.testBridge=(method,args={})=>new Promise((resolve,reject)=>{const id=crypto.randomUUID();const handler=event=>{if(event.data.id!==id)return;window.chrome.webview.removeEventListener('message',handler);event.data.error?reject(new Error(event.data.error)):resolve(event.data.result);};window.chrome.webview.addEventListener('message',handler);window.chrome.webview.postMessage({id,method,args});});});
};
const category=id=>({id,name:`Synthetic ${id}`,sortKey:id,createdAt:stamp,updatedAt:stamp,deletedAt:null});
const task=(id,deadlineDate,categoryId)=>({id,title:`Synthetic ${id}`,categoryId,sectionId:null,sortKey:id,notes:'Synthetic original memo',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate,ddayEnabled:true,completedAt:null,deletedAt:null,createdAt:stamp,updatedAt:stamp});
const tasks=[task('past','2026-09-15','past'),...Array.from({length:4},(_,i)=>task(`near-${i}`,'2026-11-25','future')),task('far','2027-01-14','far')];
const nav=()=>p.locator('[data-global-action="dday"]').click();
const group=id=>p.locator(`[data-dday-group-id="${id}"]`);
const scroll=()=>p.locator('.dday-calendar-scroll');
const firstWeek=()=>scroll().evaluate(el=>{const top=el.getBoundingClientRect().top+el.querySelector('.dday-calendar-weekdays').offsetHeight+el.clientTop;const week=[...el.querySelectorAll('[data-dday-week]')].find(w=>w.getBoundingClientRect().bottom>top+.5);return {day:week.dataset.ddayWeek,offset:week.getBoundingClientRect().top-top};});
const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const goTo=async(value)=>{await scroll().evaluate((el,value)=>{el.scrollTop=value;},value);await settle();};
const aligned=async(day)=>{await p.waitForFunction(day=>{const el=document.querySelector('.dday-calendar-scroll'),week=el.querySelector(`[data-dday-week="${day}"]`),head=el.querySelector('.dday-calendar-weekdays');return week&&Math.abs(week.getBoundingClientRect().top-el.getBoundingClientRect().top-head.offsetHeight-el.clientTop)<2;},day);};
try{
 await boot();assert.equal((await h.call('metadata')).version,'0.6.143');
 await h.call('mutation',{changes:[...['future','past','far','empty'].map(id=>({entity:'categories',value:category(id)})),...tasks.map(value=>({entity:'tasks',value}))]});
 await h.close();await boot();await nav();await p.getByRole('tab',{name:'캘린더',exact:true}).click();await aligned('2026-11-23');
 assert.match(await p.locator('.dday-calendar-toolbar h2').innerText(),/2026.*11/);
 assert(await p.locator('[data-dday-deadline="near-0"]').evaluate(el=>{const a=el.getBoundingClientRect(),b=el.closest('.dday-calendar-scroll').getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom;}));
 assert.equal(await p.locator('[data-dday-date="2026-11-25"] .dday-deadline-more').innerText(),'+2건');
 h.check('Initial Calendar opens on the nearest deadline week even when this month has no deadlines');

 const initialTop=await scroll().evaluate(el=>el.scrollTop);
 await goTo(initialTop-5*160);assert.match(await p.locator('.dday-calendar-toolbar h2').innerText(),/10월/);
 await goTo(initialTop+8*160);assert.match(await p.locator('.dday-calendar-toolbar h2').innerText(),/2027.*1월/);
 const dates=await p.locator('[data-dday-date]').evaluateAll(els=>els.map(el=>el.dataset.ddayDate));assert.equal(new Set(dates).size,dates.length);
 assert(await p.locator('[data-dday-date="2027-01-01"] time').innerText().then(value=>value.includes('2027')));
 h.check('Scrolling crosses previous/next months and New Year with unique consecutive dates and changing month heading');

 let count=await p.locator('.dday-calendar-week').count();const before=await scroll().evaluate(el=>{el.scrollTop=24;const week=el.querySelector('[data-dday-week]');return {day:week.dataset.ddayWeek,offset:week.getBoundingClientRect().top-el.getBoundingClientRect().top-el.querySelector('.dday-calendar-weekdays').offsetHeight-el.clientTop};});
 await p.waitForFunction(count=>document.querySelectorAll('.dday-calendar-week').length>count,count);await settle();const after=await firstWeek();assert.equal(after.day,before.day);assert(Math.abs(after.offset-before.offset)<2,JSON.stringify({before,after}));
 count=await p.locator('.dday-calendar-week').count();await scroll().evaluate(el=>{el.scrollTop=el.scrollHeight-el.clientHeight-24;});
 await p.waitForFunction(count=>document.querySelectorAll('.dday-calendar-week').length>count,count);await settle();assert.equal(await p.locator('.dday-calendar-week').count(),count+12);
 h.check('Earlier/later weeks load at both edges; prepending retains the visible week and pixel position');

 for(let step=0;step<6;step++){
  const prior=await scroll().evaluate(el=>{el.scrollTop=el.scrollHeight-el.clientHeight-24;const top=el.getBoundingClientRect().top+el.querySelector('.dday-calendar-weekdays').offsetHeight+el.clientTop,weeks=[...el.querySelectorAll('[data-dday-week]')],week=weeks.find(w=>w.getBoundingClientRect().bottom>top+.5);return {start:weeks[0].dataset.ddayWeek,count:weeks.length,day:week.dataset.ddayWeek,offset:week.getBoundingClientRect().top-top};});
  await p.waitForFunction(prior=>{const weeks=document.querySelectorAll('[data-dday-week]');return weeks.length!==prior.count||weeks[0].dataset.ddayWeek!==prior.start;},prior);await settle();const current=await firstWeek();assert.equal(current.day,prior.day);assert(Math.abs(current.offset-prior.offset)<2);assert(await p.locator('.dday-calendar-week').count()<=78);
 }
 h.check('Long scrolling trims distant weeks at the 78-week limit without moving the visible date');

 await group('future').click();await aligned('2026-11-23');await group('past').click();await aligned('2026-09-14');
 await group('far').click();await aligned('2027-01-11');await p.locator('.dday-calendar-toolbar').getByRole('button',{name:'오늘',exact:true}).click();await aligned('2026-10-26');
 await p.getByRole('button',{name:'D-Day 다음 달',exact:true}).click();await aligned('2026-10-26');
 // November has no far-group deadline, so its first week is Oct 26; its heading remains November.
 assert.match(await p.locator('.dday-calendar-toolbar h2').innerText(),/11월/);
 await p.getByRole('button',{name:'D-Day 다음 달',exact:true}).click();await aligned('2026-11-30');
 await p.getByRole('button',{name:'D-Day 다음 달',exact:true}).click();await aligned('2027-01-11');
 h.check('Category filters refocus real deadlines; Today and month buttons still navigate, including empty months');

 await group('all').click();await p.getByRole('button',{name:'전체 6개 펼치기',exact:true}).click();await p.getByRole('button',{name:'Synthetic far 기준일 달로 이동',exact:true}).click();await aligned('2027-01-11');await p.getByRole('button',{name:'접기',exact:true}).click();
 await group('future').click();await p.getByRole('button',{name:'마감일만',exact:true}).click();await aligned('2026-11-23');
 assert.equal(await p.locator('[data-dday-period]').count(),0);const beforeDetail=await firstWeek();
 await p.locator('[data-dday-date="2026-11-25"] .dday-deadline-more').click();assert.equal(await p.locator('.dday-popover-item').count(),4);await p.keyboard.press('Escape');
 await p.locator('[data-dday-deadline="near-0"]').press('Enter');await p.getByRole('textbox',{name:'할 일 제목 수정',exact:true}).waitFor();await p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();
 assert.deepEqual(await firstWeek(),beforeDetail);assert.equal(await h.call('snapshot').then(s=>s.tasks.find(t=>t.id==='near-0').notes),'Synthetic original memo');
 h.check('Legend jumps to the exact week; deadline-only mode, overflow and keyboard details preserve calendar position and notes');

 for(const theme of ['Zeus','Artemis']){
  await p.locator('.myth-identity').click();await p.getByRole('button',{name:`${theme} 테마`,exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();
  await p.screenshot({path:path.join(h.run,`scroll-${theme}.png`)});
  const geometry=await scroll().evaluate(el=>({height:innerHeight,top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom}));assert(geometry.bottom<=geometry.height,JSON.stringify(geometry));
 }
 await p.setViewportSize({width:920,height:700});await settle();assert(await scroll().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
 await scroll().focus();const oldTop=await scroll().evaluate(el=>el.scrollTop);await p.keyboard.press('PageDown');await settle();assert(await scroll().evaluate((el,oldTop)=>el.scrollTop>oldTop,oldTop));
 assert.deepEqual(h.errors,[]);assert.deepEqual((await h.snapshot()).tasks.map(t=>[t.id,t.deadlineDate,t.notes]).sort(),tasks.map(t=>[t.id,t.deadlineDate,t.notes]).sort());
 h.check('Light/dark and narrow calendars fit the viewport, support keyboard scrolling and preserve synthetic task data');
 const current=(await h.snapshot()).tasks;await h.call('mutation',{changes:current.map(value=>({entity:'tasks',value:{...value,completedAt:stamp}}))});await h.close();await boot();await nav();await aligned('2026-10-26');assert.match(await p.locator('.dday-calendar-summary').innerText(),/전체 0개/);assert.equal(await p.locator('[data-dday-deadline]').count(),0);
 h.check('Empty calendars reopen on the current week with the saved Calendar/deadline-only mode');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
