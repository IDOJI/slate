import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.162';
const h=await nativeHarness('google-readonly');let p;
try{
 p=await h.boot();const before=await h.snapshot(),pending=(await h.call('metadata')).pendingCount;
 await p.evaluate(()=>{
  window.googleReadFixture={writes:[],opened:[],failOpen:false,failed:false};
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
   const f=window.googleReadFixture;
   if(method==='google.status')return {configured:true,connected:true,connecting:false,lastError:'',mode:'oauth',accountEmail:'synthetic@example.test',canCreate:true,canDelete:true};
   if(method==='google.calendars')return {items:[{id:'fixture',summary:'Synthetic calendar',primary:true,accessRole:'owner'}]};
   if(method==='google.events'){
    if(f.failed)throw Error('Synthetic read failure');
    const a=new Date(args.timeMin),b=new Date(args.timeMax),key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),time=h=>{const d=new Date(a);d.setHours(h,0,0,0);return d.toISOString();};
    return {items:[{id:'timed',etag:'v1',summary:'Synthetic timed Google',htmlLink:'https://calendar.google.com/calendar/event?eid=synthetic',start:{dateTime:time(9)},end:{dateTime:time(10)}},{id:'recurring',etag:'v1',recurringEventId:'series',summary:'Synthetic repeating Google',start:{dateTime:time(11)},end:{dateTime:time(12)}},{id:'all-day',etag:'v1',summary:'Synthetic all-day Google',start:{date:key(a)},end:{date:key(b)}}]};
   }
   if(/^google\.(update|push|create|delete)$/.test(method)){f.writes.push(method);throw Error('Unexpected Google write');}
   if(method==='shell.openUrl'){if(f.failOpen)throw Error('Synthetic open failure');f.opened.push(args.url);return {openedUrl:args.url};}
   return window.testBridge(method,args);
  };
 });
 await p.locator('[data-global-action=timetable]').click();await p.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await p.getByRole('button',{name:'시간표 이전 날짜',exact:true}).click();
 const timed=()=>p.locator('.google-block').filter({has:p.getByText('Synthetic timed Google',{exact:true})});await timed().waitFor();
 for(const scope of ['전체','업무','업무 외']){
  await p.getByRole('group',{name:'시간표 표시 범위',exact:true}).getByRole('button',{name:scope,exact:true}).click();
  assert.equal(await p.locator('.google-block').count(),2);assert.equal(await p.locator('.timetable-all-day button').filter({hasText:'Synthetic all-day Google'}).count(),1);assert.equal(await p.locator('.google-calendar-toolbar').count(),1);
  assert.equal(await p.locator('.google-block .timetable-resize,.google-editable').count(),0);assert.equal(await p.getByRole('button',{name:/Google 일정 추가|Google로 보내기|할 일로 가져오기/}).count(),0);
 }
 h.check('All, Work and Non-work retain timed, repeating and all-day events with read-only controls even on a legacy owner host');
 await timed().focus();await p.keyboard.press('ArrowDown');await p.keyboard.press('Shift+ArrowUp');await timed().focus();await p.keyboard.press('Enter');await p.waitForFunction(()=>window.googleReadFixture.opened.length===1);assert.equal(await p.locator('[role=dialog]').count(),0);
 await timed().dblclick();await p.waitForFunction(()=>window.googleReadFixture.opened.length===2);assert.equal((await p.evaluate(()=>window.googleReadFixture.opened))[0],'https://calendar.google.com/calendar/event?eid=synthetic');
 await p.locator('.timetable-all-day button').filter({hasText:'Synthetic all-day Google'}).click();await p.getByRole('button',{name:'Google Calendar에서 열기',exact:true}).click();await p.waitForFunction(()=>window.googleReadFixture.opened.length===4);
 assert((await p.evaluate(()=>window.googleReadFixture.opened)).slice(2).every(url=>url.startsWith('https://calendar.google.com/calendar/u/0/r/day/')));
 h.check('Enter, double-click, all-day and toolbar actions open Google Calendar without creating local tasks');
 await p.locator('.timetable-scroll').evaluate(el=>el.scrollTop=8*60*1.4);const box=await timed().boundingBox();assert(box);await p.mouse.move(box.x+20,box.y+20);await p.mouse.down();await p.mouse.move(box.x+20,box.y+65,{steps:8});await p.mouse.up();
 assert.equal(await p.locator('.time-table.is-dragging,.timetable-resize').filter({has:p.getByText('Synthetic timed Google',{exact:true})}).count(),0);assert.deepEqual(await p.evaluate(()=>window.googleReadFixture.writes),[]);
 for(const method of ['google.update','google.push','google.create','google.delete'])await assert.rejects(h.call(method),/읽기 전용/);
 assert.deepEqual(await h.snapshot(),before);assert.equal((await h.call('metadata')).pendingCount,pending);
 h.check('Mouse/keyboard gestures and direct native write commands leave Google events, local tasks and the outbox untouched');
 await p.evaluate(()=>window.googleReadFixture.failOpen=true);await timed().focus();await p.keyboard.press('Enter');await p.getByRole('alert').filter({hasText:'Synthetic open failure'}).waitFor();assert.equal(await p.locator('.google-block').count(),2);await p.evaluate(()=>window.googleReadFixture.failOpen=false);await timed().focus();await p.keyboard.press('Enter');await p.getByRole('alert').filter({hasText:'Synthetic open failure'}).waitFor({state:'hidden'});
 await p.evaluate(()=>window.googleReadFixture.failed=true);await p.getByRole('button',{name:'새로고침',exact:true}).click();await p.getByRole('alert').filter({hasText:'Synthetic read failure'}).waitFor();assert.deepEqual(await h.snapshot(),before);await p.evaluate(()=>window.googleReadFixture.failed=false);await p.getByRole('button',{name:'새로고침',exact:true}).click();await timed().waitFor();
 h.check('Open/read failures remain visible, preserve tasks and allow a successful refresh retry');
 await h.screenshot('google-readonly-work-nonwork');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
