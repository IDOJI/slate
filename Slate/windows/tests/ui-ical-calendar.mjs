import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.33';const h=await nativeHarness('ical-calendar');
try{
 const p=await h.boot();const day=await p.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 await p.evaluate(day=>{
  const stamp=day.replaceAll('-','');window.icalFixture={connected:false,calls:[],name:'테스트 루틴',ics:`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:daily-routine\r\nDTSTART:${stamp}T070000\r\nDTEND:${stamp}T073000\r\nRRULE:FREQ=DAILY\r\nSUMMARY:매일 몸풀기\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`};
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{const f=window.icalFixture;f.calls.push({method,force:args.force});
   const status=()=>({configured:f.connected,connected:f.connected,connecting:false,mode:'ical',calendarName:f.name,lastSyncedAt:new Date().toISOString(),lastError:''});
   if(method==='google.status')return status();if(method==='google.connect'){f.connected=true;return status();}if(method==='google.disconnect'){f.connected=false;return status();}
   if(method==='google.calendars')return {items:f.connected?[{id:'fixture-ical',summary:f.name,primary:true,accessRole:'reader'}]:[]};
   if(method==='google.events')return {ics:f.ics,lastSyncedAt:new Date().toISOString()};return window.testBridge(method,args);
  };
 },day);
 await p.getByRole('button',{name:'테마 설정',exact:true}).click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();
 const settings=p.locator('.google-calendar-settings'),input=settings.getByLabel('비공개 iCal 주소');await input.waitFor();assert.equal(await input.getAttribute('type'),'password');
 assert.equal(await settings.getByRole('button',{name:/Google 계정/}).count(),0);assert.equal(await settings.getByLabel(/OAuth/).count(),0);
 await input.fill('https://calendar.google.com/calendar/ical/test%40example.test/private-testsecret/basic.ics');await settings.getByRole('button',{name:'연결',exact:true}).click();
 await settings.getByText('✓ 테스트 루틴 연결됨',{exact:true}).waitFor();assert.equal(await input.inputValue(),'');await settings.getByText(/마지막 가져오기:/).waitFor();h.check('Settings use a masked private iCal URL with connection name and last fetch time; no OAuth controls');
 await settings.getByRole('button',{name:'새로고침',exact:true}).click();assert.ok(await p.evaluate(()=>window.icalFixture.calls.some(c=>c.method==='google.events'&&c.force===true)));
 await h.screenshot('ical-settings');await p.getByRole('button',{name:'설정 닫기'}).click();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();await p.locator('.google-block').filter({hasText:'매일 몸풀기'}).waitFor();assert.equal(await p.locator('.google-block').count(),1);
 await p.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await p.locator('.google-block').filter({hasText:'매일 몸풀기'}).waitFor();assert.equal(await p.locator('.google-block').count(),1);assert.equal((await h.snapshot()).tasks.length,0);
 h.check('Recurring ICS events appear on successive days in Google lane without creating local tasks');
 await p.locator('.google-block').filter({hasText:'매일 몸풀기'}).dblclick();await h.until(d=>d.tasks.length===1);assert.equal((await h.snapshot()).tasks[0].title,'매일 몸풀기');h.check('An ICS occurrence can still be imported as a separate Slate task');
 await p.getByRole('button',{name:'테마 설정',exact:true}).click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();await settings.getByRole('button',{name:'연결 해제',exact:true}).click();await settings.getByRole('button',{name:'연결',exact:true}).waitFor();
 await p.getByRole('button',{name:'설정 닫기'}).click();await p.locator('.google-block').waitFor({state:'hidden'});assert.equal((await h.snapshot()).tasks.length,1);h.check('Disconnect removes Google overlays and retains imported tasks');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){try{await h.screenshot('failure');await h.close();}catch{}await h.report(e);console.error(e);process.exitCode=1;}
