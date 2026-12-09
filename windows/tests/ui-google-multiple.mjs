import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.164';
const h=await nativeHarness('google-multiple');let p;
const section=()=>p.locator('.google-calendar-settings'),rows=()=>section().locator('.google-calendar-row');
const address=id=>`https://calendar.google.com/calendar/ical/${id}%40example.test/private-SYNTHETIC/basic.ics`;
const show=async(name,value)=>{const checkbox=rows().filter({hasText:name}).getByRole('checkbox');if(await checkbox.isChecked()!==value)await checkbox.click();await p.waitForFunction(({name,value})=>[...document.querySelectorAll('.google-calendar-row')].find(row=>row.textContent.includes(name))?.querySelector('input').checked===value,{name,value});await p.waitForFunction(()=>document.querySelector('.google-calendar-settings').getAttribute('aria-busy')==='false');};
try{
 p=await h.boot();const before=await h.snapshot(),pending=(await h.call('metadata')).pendingCount;
 await p.evaluate(()=>{
  window.multiGoogle={feeds:[],reads:[],changes:[],failed:false,account:false,writes:[]};
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
   const f=window.multiGoogle;
   if(method==='google.status')return {configured:true,connected:!!f.feeds.length||f.account,connecting:false,lastError:'',mode:f.account?'mixed':'ical',multiCalendar:true,incrementalSync:f.account,oauth:{configured:true,connected:f.account,connecting:false,lastError:'',accountEmail:'synthetic@example.test'}};
   if(method==='google.calendars')return {items:[...f.feeds.map(feed=>({id:feed.id,summary:feed.name,primary:true,accessRole:'reader',source:'ical'})),...(f.account?[{id:'account',summary:'OAuth synthetic',accessRole:'reader',source:'oauth'}]:[])]};
   if(method==='google.connect'){
    if(!args.add)throw Error('Expected additive connection');
    if(f.failed)throw Error('Synthetic connection failure');
    const existing=f.feeds.find(feed=>feed.url===args.url);if(existing)return {calendarId:existing.id,added:false};
    const feed={id:'ical-fixture-'+f.feeds.length,name:args.name||'Unnamed synthetic',url:args.url};f.feeds.push(feed);return {calendarId:feed.id,added:true};
   }
   if(method==='google.disconnect'){f.feeds=f.feeds.filter(feed=>feed.id!==args.calendarId);return {};}
   if(method==='google.changes'){f.changes.push(args.calendarId);return {items:[],nextSyncToken:'synthetic-checkpoint'};}
   if(method==='google.events'){
    f.reads.push(args.calendarId);const local=new Date(args.timeMin),day=[local.getFullYear(),String(local.getMonth()+1).padStart(2,'0'),String(local.getDate()).padStart(2,'0')].join('-'),time=h=>{const d=new Date(args.timeMin);d.setHours(h,0,0,0);return d.toISOString();};
    if(args.calendarId==='account')return {items:[{id:'oauth',summary:'OAuth synthetic event',start:{dateTime:time(13)},end:{dateTime:time(14)}}]};
    const feed=f.feeds.find(item=>item.id===args.calendarId);if(!feed)throw Error('Unknown synthetic calendar');
    return {ics:`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Synthetic//EN\r\nBEGIN:VEVENT\r\nUID:${feed.id}\r\nDTSTART:${day.replaceAll('-','')}T090000\r\nDTEND:${day.replaceAll('-','')}T100000\r\nSUMMARY:${feed.name} event\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`};
   }
   if(/^google\.(push|create|update|delete)$/.test(method)){f.writes.push(method);throw Error('Unexpected Google write');}
   return window.testBridge(method,args);
  };
 });
 await p.getByRole('button',{name:'설정',exact:true}).click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();
 const add=async(name,id)=>{await section().getByRole('textbox',{name:'캘린더 이름 (선택)',exact:true}).fill(name);await section().getByLabel('비공개 iCal 주소',{exact:true}).fill(address(id));await section().getByRole('button',{name:'캘린더 추가',exact:true}).click();await section().getByRole('status').filter({hasText:'캘린더를 추가했습니다.'}).waitFor();await p.waitForFunction(()=>document.querySelector('.google-calendar-settings').getAttribute('aria-busy')==='false');};
 await add('Work synthetic','work');await add('Personal synthetic','personal');assert.equal(await rows().count(),2);assert(await rows().filter({hasText:'Work synthetic'}).getByRole('checkbox').isChecked());assert(await rows().filter({hasText:'Personal synthetic'}).getByRole('checkbox').isChecked());assert.equal(await section().getByLabel('비공개 iCal 주소',{exact:true}).inputValue(),'');
 h.check('Settings adds and checks two independent calendars, keeps previous connections and clears the private-address field after saving');
 await section().getByLabel('비공개 iCal 주소',{exact:true}).fill(address('work'));await section().getByRole('button',{name:'캘린더 추가',exact:true}).click();await section().getByRole('status').filter({hasText:'이미 연결된 캘린더입니다.'}).waitFor();assert.equal(await rows().count(),2);h.check('Adding an existing address shows duplicate feedback without another calendar');
 await show('Personal synthetic',false);await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await p.locator('[data-global-action=timetable]').click();await p.locator('.google-block').filter({hasText:'Work synthetic event'}).waitFor();assert.equal(await p.locator('.google-block').count(),1);
 await p.evaluate(()=>window.multiGoogle.reads=[]);await p.getByRole('button',{name:'Google 캘린더 전체 동기화',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='done');const reads=await p.evaluate(()=>window.multiGoogle.reads);assert.deepEqual(reads,['ical-fixture-0','ical-fixture-1']);assert.equal(await p.locator('.google-block').count(),1);h.check('Hidden iCal calendars stay hidden while the footer refreshes every connected calendar');
 await p.getByRole('button',{name:'설정',exact:true}).click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();await show('Personal synthetic',true);await p.evaluate(()=>window.multiGoogle.failed=true);await section().getByLabel('비공개 iCal 주소',{exact:true}).fill(address('failed'));await section().getByRole('button',{name:'캘린더 추가',exact:true}).click();await section().getByRole('alert').filter({hasText:'Synthetic connection failure'}).waitFor();assert.equal(await rows().count(),2);await p.evaluate(()=>window.multiGoogle.failed=false);h.check('Failed additions preserve all connections and leave the address available for retry');
 await section().getByRole('button',{name:'Personal synthetic 연결 해제',exact:true}).click();await p.waitForFunction(()=>document.querySelectorAll('.google-calendar-row').length===1);assert(await rows().filter({hasText:'Work synthetic'}).getByRole('checkbox').isChecked());h.check('An individual disconnect removes only the chosen connection');
 await p.evaluate(()=>{window.multiGoogle.account=true;window.multiGoogle.changes=[];});await section().getByRole('button',{name:'지금 동기화',exact:true}).click();await rows().filter({hasText:'OAuth synthetic'}).waitFor();await p.waitForFunction(()=>document.querySelector('.google-calendar-settings').getAttribute('aria-busy')==='false');assert.deepEqual(await p.evaluate(()=>window.multiGoogle.changes),['account']);assert.equal(await rows().count(),2);h.check('Existing Google-account calendars and private feeds appear together with the correct read-only read routes');
 for(const key of ['google.ical.sources','google.ical.source.ical-test'])await assert.rejects(h.call('settings.get',{key}),/보안 정보/);
 assert.deepEqual(await h.snapshot(),before);assert.equal((await h.call('metadata')).pendingCount,pending);assert.deepEqual(await p.evaluate(()=>window.multiGoogle.writes),[]);assert.deepEqual(h.errors,[]);await h.screenshot('multiple-calendars-light');h.check('Private source storage stays blocked from generic bridge access; task data, outbox and Google write protection are unchanged');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
