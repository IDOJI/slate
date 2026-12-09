import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.165';
const h=await nativeHarness('google-blocks');let p;
const block=title=>p.locator('.google-block').filter({has:p.getByText(title,{exact:true})});
const menu=()=>p.getByRole('menu',{name:'일정 메뉴',exact:true});
const color=async locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
const settings=async()=>{await p.getByRole('button',{name:'설정',exact:true}).click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();};
const ready=()=>p.waitForFunction(()=>document.querySelector('.google-calendar-settings')?.getAttribute('aria-busy')==='false');
const pick=async(name,value)=>p.getByLabel(name,{exact:true}).evaluate((el,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);
try{
 p=await h.boot();const before=await h.snapshot(),pending=(await h.call('metadata')).pendingCount;
 await p.evaluate(()=>{
  window.blockGoogle={opened:[],writes:[],paletteReads:0,failSave:false,changed:false};
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
   const f=window.blockGoogle;
   if(method==='google.status')return {configured:true,connected:true,connecting:false,lastError:'',mode:'mixed',multiCalendar:true};
   if(method==='google.calendars')return {items:[{id:'work',source:'oauth',summary:'팀 캘린더',summaryOverride:'공유 업무',primary:true,accessRole:'owner',backgroundColor:'#16a765'},{id:'personal',source:'oauth',summary:'개인 캘린더',accessRole:'reader',backgroundColor:f.changed?'#cc33aa':'#4986e7'},{id:'ical-routine',source:'ical',summary:'루틴 캘린더',accessRole:'reader'},{id:'ical-hobby',source:'ical',summary:'취미 캘린더',accessRole:'reader'}]};
   if(method==='google.colors'){f.paletteReads++;if(f.failPalette)throw Error('Synthetic palette failure');return {event:{'2':{background:f.changed?'#fbd75b':'#dc2127'}},calendar:{}};}
   if(method==='google.events'){
    const start=new Date(args.timeMin),end=new Date(args.timeMax),key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),time=hour=>{const d=new Date(start);d.setHours(hour,0,0,0);return d.toISOString();};
    const item=(id,summary,a,b,extra={})=>({id,summary,start:{dateTime:time(a)},end:{dateTime:time(b)},...extra});
    if(args.calendarId==='work')return {items:[item('override','업무 일정',9,10,{colorId:'2',htmlLink:'https://calendar.google.com/calendar/event?eid=synthetic'}),item('default','캘린더 기본 일정',10,11)]};
    if(args.calendarId==='personal')return {items:[item('personal','개인 일정',9,10),{id:'all-day',summary:'개인 종일',start:{date:key(start)},end:{date:key(end)}}]};
    const routine=args.calendarId==='ical-routine';return {ics:`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Synthetic//EN\r\n${routine?'X-APPLE-CALENDAR-COLOR:#b99aff\r\n':''}BEGIN:VEVENT\r\nUID:${args.calendarId}\r\nDTSTART:${key(start).replaceAll('-','')}T${routine?'11':'12'}0000\r\nDTEND:${key(start).replaceAll('-','')}T${routine?'12':'13'}0000\r\nSUMMARY:${routine?'루틴':'취미'} 일정\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`};
   }
   if(method==='settings.set'&&args.key==='google.calendarColors'&&f.failSave)throw Error('Synthetic color save failure');
   if(method==='shell.openUrl'){f.opened.push(args.url);return {};}
   if(/^google\.(update|push|create|delete)$/.test(method)){f.writes.push(method);throw Error('Unexpected Google write');}
   return window.testBridge(method,args);
  };
 });
 await p.locator('[data-global-action=timetable]').click();await p.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await block('업무 일정').waitFor();
 await settings();await ready();for(const name of ['개인 캘린더','루틴 캘린더','취미 캘린더']){await p.locator('.google-calendar-row').filter({hasText:name}).getByRole('checkbox').click();await p.waitForFunction(name=>[...document.querySelectorAll('.google-calendar-row')].find(el=>el.textContent.includes(name)).querySelector('input[type=checkbox]').checked,name);await ready();}await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await block('취미 일정').waitFor();
 assert.equal(await color(block('업무 일정')),'rgb(220, 33, 39)');assert.equal(await color(block('캘린더 기본 일정')),'rgb(22, 167, 101)');assert.equal(await color(block('개인 일정')),'rgb(73, 134, 231)');assert.equal(await color(block('루틴 일정')),'rgb(185, 154, 255)');assert.notEqual(await color(block('취미 일정')),await color(block('루틴 일정')));
 const allDay=()=>p.locator('.timetable-all-day button').filter({hasText:'개인 종일'});assert.equal(await color(allDay()),'rgb(73, 134, 231)');assert((await p.locator('.google-block').allTextContents()).every(text=>!text.includes('Google')));assert.equal(await p.locator('.google-block button').count(),0);assert.equal(await allDay().textContent(),'개인 종일');
 h.check('API event colors override calendar RGB; other calendars, iCal metadata and all-day blocks have their own colors without repeated labels');
 await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop=8*60*1.4);await block('업무 일정').click({button:'right'});await menu().waitFor();assert.match(await menu().textContent(),/공유 업무/);assert.equal(await menu().getByRole('menuitem').count(),1);await menu().getByRole('menuitem',{name:'구글 캘린더에서 열기',exact:true}).click();assert.deepEqual(await p.evaluate(()=>window.blockGoogle.opened),['https://calendar.google.com/calendar/event?eid=synthetic']);
 h.check('Right-click shows the provider calendar display name and opens the exact safe event URL with a single read-only action');
 await block('업무 일정').focus();await p.keyboard.press('Shift+F10');await menu().waitFor();await p.keyboard.press('Escape');assert.equal(await menu().count(),0);assert(await block('업무 일정').evaluate(el=>document.activeElement===el));
 await allDay().click({button:'right'});assert.match(await menu().textContent(),/개인 캘린더/);await menu().getByRole('menuitem').click();assert.match((await p.evaluate(()=>window.blockGoogle.opened)).at(-1),/^https:\/\/calendar.google.com\/calendar\/u\/0\/r\/day\//);
 h.check('Keyboard context menu and Escape restore focus; all-day context menus show their own calendar and open the selected date when no event link exists');
 await block('업무 일정').evaluate(el=>el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:innerWidth-1,clientY:innerHeight-1})));await menu().waitFor();const rect=await menu().boundingBox(),viewport=p.viewportSize()??await p.evaluate(()=>({width:innerWidth,height:innerHeight}));assert(rect.x>=8&&rect.y>=8&&rect.x+rect.width<=viewport.width-7&&rect.y+rect.height<=viewport.height-7);
 await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop+=25);await menu().waitFor({state:'detached'});await block('업무 일정').click({button:'right'});await p.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await menu().waitFor({state:'detached'});await block('업무 일정').waitFor();
 for(const scope of ['업무','업무 외','전체']){await p.getByRole('group',{name:'시간표 표시 범위',exact:true}).getByRole('button',{name:scope,exact:true}).click();assert.equal(await p.locator('.google-block').count(),5);assert.equal(await color(block('업무 일정')),'rgb(220, 33, 39)');}
 h.check('Menus stay within the viewport and dismiss on scroll/date changes; every scope preserves all calendar colors');
 await settings();await ready();await pick('루틴 캘린더 표시 색상','#335577');await p.waitForFunction(()=>document.querySelector('[aria-label="루틴 캘린더 표시 색상"]').value==='#335577');await ready();assert.match(await h.call('settings.get',{key:'google.calendarColors'}),/#335577/);await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await p.waitForFunction(()=>[...document.querySelectorAll('.google-block')].some(el=>el.textContent.includes('루틴 일정')&&getComputedStyle(el).backgroundColor==='rgb(51, 85, 119)'));
 await settings();await ready();await p.getByLabel('루틴 캘린더 표시 색상',{exact:true}).scrollIntoViewIfNeeded();await h.screenshot('calendar-colors-settings');await p.evaluate(()=>window.blockGoogle.failSave=true);await pick('루틴 캘린더 표시 색상','#abcdef');await p.locator('.google-calendar-settings').getByRole('alert').filter({hasText:'캘린더 설정을 저장하지 못했습니다.'}).waitFor();assert.equal(await p.getByLabel('루틴 캘린더 표시 색상',{exact:true}).inputValue(),'#335577');assert.match(await h.call('settings.get',{key:'google.calendarColors'}),/#335577/);
 await p.evaluate(()=>window.blockGoogle.failSave=false);await p.getByRole('button',{name:'루틴 캘린더 기본색 복원',exact:true}).click();await p.waitForFunction(()=>!document.querySelector('[aria-label="루틴 캘린더 기본색 복원"]'));await ready();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();assert.equal(await color(block('루틴 일정')),'rgb(185, 154, 255)');
 h.check('iCal display color saves locally, applies to blocks, restores the previous value on save failure and resets to the feed/default color');
 await p.evaluate(()=>window.blockGoogle.changed=true);await p.getByRole('button',{name:'Google 캘린더 전체 동기화',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='done');await p.waitForFunction(()=>[...document.querySelectorAll('.google-block,.timetable-all-day button')].filter(el=>el.textContent.includes('개인 일정')||el.textContent.includes('개인 종일')).every(el=>getComputedStyle(el).backgroundColor==='rgb(204, 51, 170)'));assert.equal(await color(block('업무 일정')),'rgb(251, 215, 91)');assert.equal(await color(block('개인 일정')),'rgb(204, 51, 170)');assert.equal(await color(allDay()),'rgb(204, 51, 170)');assert((await p.evaluate(()=>window.blockGoogle.paletteReads))>=2);
 await h.screenshot('calendar-colors-light');await p.locator('.myth-identity').click();await p.getByRole('button',{name:'Hades 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await block('업무 일정').click({button:'right'});await h.screenshot('calendar-context-dark');assert.equal(await color(block('업무 일정')),'rgb(251, 215, 91)');await p.keyboard.press('Escape');
 assert.deepEqual(await p.evaluate(()=>window.blockGoogle.writes),[]);assert.deepEqual(await h.snapshot(),before);assert.equal((await h.call('metadata')).pendingCount,pending);assert.deepEqual(h.errors,[]);
 h.check('Full sync reloads changed event palettes and calendar colors; dark theme, task data, outbox and read-only boundaries remain intact');
 await p.evaluate(()=>window.blockGoogle.failPalette=true);await p.getByRole('button',{name:'Google 캘린더 전체 동기화',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='done');assert.equal(await color(block('업무 일정')),'rgb(251, 215, 91)');assert.equal(await color(block('개인 일정')),'rgb(204, 51, 170)');h.check('Optional palette failure retains cached colors and does not prevent calendar/event refresh');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
