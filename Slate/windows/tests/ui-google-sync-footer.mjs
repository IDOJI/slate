import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.163';
const h=await nativeHarness('google-sync-footer');let p;
const control=()=>p.locator('.sidebar-bottom').getByRole('button',{name:'Google 캘린더 전체 동기화',exact:true});
try{
 p=await h.boot();await control().waitFor();assert(await control().isDisabled());assert.match(await control().getAttribute('title'),/연결하면/);h.check('Disconnected footer exposes an accessible disabled sync button without starting authentication');
 await h.call('settings.set',{key:'google.calendarIds',value:'["visible"]'});
 await h.call('settings.set',{key:'google.autoSync',value:'false'});await h.close();p=await h.boot();
 await p.evaluate(()=>{
  window.allGoogle={calls:[],changes:[],writes:[],failed:'',waiting:false,gate:null,connected:true,incremental:false};
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
   const f=window.allGoogle;
   if(method==='google.status')return {configured:true,connected:f.connected,connecting:false,lastError:'',mode:'oauth',accountEmail:'synthetic@example.test',canCreate:true,canDelete:true,incrementalSync:f.incremental};
   if(method==='google.calendars')return {items:[{id:'visible',summary:'Displayed synthetic calendar',primary:true,accessRole:'owner'},{id:'hidden',summary:'Hidden synthetic calendar',accessRole:'reader'},{id:'third',summary:'Third synthetic calendar',accessRole:'writer'},{id:'free',summary:'Availability only',accessRole:'freeBusyReader'}]};
   if(method==='google.changes'){f.changes.push(args.calendarId);return {items:[],nextSyncToken:'synthetic-'+args.calendarId};}
   if(method==='google.events'){
    f.calls.push({...args});if(f.waiting){f.waiting=false;await new Promise(resolve=>f.gate=resolve);}
    if(f.failed===args.calendarId)throw Error('Synthetic calendar read failed');
    const start=new Date(args.timeMin),end=new Date(args.timeMin);start.setHours(9,0,0,0);end.setHours(10,0,0,0);
    return {items:[{id:args.calendarId,summary:args.calendarId+' synthetic event',start:{dateTime:start.toISOString()},end:{dateTime:end.toISOString()}}]};
   }
   if(/^google\.(push|create|update|delete)$/.test(method)){f.writes.push(method);throw Error('Unexpected Google write');}
   return window.testBridge(method,args);
  };
 });
 await p.locator('[data-global-action=timetable]').click();await p.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await p.getByRole('button',{name:'시간표 이전 날짜',exact:true}).click();await p.locator('.google-block').filter({hasText:'visible synthetic event'}).waitFor();await control().waitFor({state:'visible'});await p.waitForFunction(()=>!document.querySelector('.sidebar-google-sync').disabled);
 const before=await h.snapshot(),pending=(await h.call('metadata')).pendingCount;
 await p.locator('[data-global-action=inbox]').click();await p.evaluate(()=>{window.allGoogle.calls=[];window.allGoogle.waiting=true;});await control().click();await p.waitForFunction(()=>!!window.allGoogle.gate);
 assert.equal(await control().getAttribute('aria-busy'),'true');assert(await control().isDisabled());await p.evaluate(()=>document.querySelector('.sidebar-google-sync').click());assert.equal((await p.evaluate(()=>window.allGoogle.calls)).length,1);
 await p.evaluate(()=>window.allGoogle.gate());await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='done');await p.getByRole('status').filter({hasText:'전체 동기화를 완료'}).waitFor();
 let calls=await p.evaluate(()=>window.allGoogle.calls);assert.deepEqual(calls.map(c=>c.calendarId),['visible','hidden','third']);assert(calls.every(c=>c.force===true));assert.equal(await h.call('settings.get',{key:'google.calendarIds'}),'["visible"]');assert.equal(await h.call('settings.get',{key:'google.autoSync'}),'false');
 h.check('Footer sync works outside the timetable, fetches all readable calendars including hidden ones, forces reload and blocks duplicate clicks');
 await p.locator('[data-global-action=timetable]').click();assert.equal(await p.locator('.google-block').count(),1);assert.equal(await p.locator('.google-block').filter({hasText:'hidden synthetic event'}).count(),0);assert.deepEqual(await h.snapshot(),before);assert.equal((await h.call('metadata')).pendingCount,pending);assert.deepEqual(await p.evaluate(()=>window.allGoogle.writes),[]);
 h.check('All-calendar reload keeps display choices, automatic-sync preference, read-only behavior, task data and the outbox unchanged');
 await p.evaluate(()=>{window.allGoogle.calls=[];window.allGoogle.failed='visible';});await control().click();await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='failed');await p.getByRole('status').filter({hasText:'동기화에 실패'}).waitFor();assert.deepEqual((await p.evaluate(()=>window.allGoogle.calls)).map(c=>c.calendarId),['visible','hidden','third']);assert.match(await control().getAttribute('title'),/Synthetic calendar read failed/);assert.equal(await p.locator('.google-block').count(),1);
 await p.evaluate(()=>{window.allGoogle.failed='';window.allGoogle.calls=[];});await control().click();await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='done');assert.deepEqual((await p.evaluate(()=>window.allGoogle.calls)).map(c=>c.calendarId),['visible','hidden','third']);assert(!await control().isDisabled());
 h.check('A failed calendar does not prevent remaining reads; failure feedback preserves the last display and retry succeeds');
 await p.evaluate(()=>{window.allGoogle.incremental=true;window.allGoogle.calls=[];window.allGoogle.changes=[];});await control().click();await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='done');assert.deepEqual(await p.evaluate(()=>window.allGoogle.changes),['visible','hidden','third']);assert.deepEqual((await p.evaluate(()=>window.allGoogle.calls)).map(c=>c.calendarId),['visible','hidden','third']);h.check('Current OAuth hosts refresh every calendar change feed and date projection even with no reported changes');
 await p.setViewportSize({width:1100,height:760});await h.screenshot('expanded-light');await p.locator('.project-sidebar-toggle').click();const bounds=await control().boundingBox(),side=await p.locator('.project-sidebar-shell').boundingBox();assert(bounds&&side);assert(bounds.x>=side.x&&bounds.x+bounds.width<=side.x+side.width+1);await control().focus();await p.keyboard.press('Enter');await p.waitForFunction(()=>document.querySelector('.sidebar-google-sync').dataset.syncState==='done');await h.screenshot('collapsed-light');
 await p.locator('.myth-identity').click();await p.getByRole('button',{name:'Hades 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('collapsed-dark');await p.locator('.project-sidebar-toggle').click();await h.screenshot('expanded-dark');assert(await control().isVisible());assert.deepEqual(h.errors,[]);assert.deepEqual(await h.snapshot(),before);h.check('Button stays visible and keyboard-accessible in expanded/compact sidebars with light/dark screenshots');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
