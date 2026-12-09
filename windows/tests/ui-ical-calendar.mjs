import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.95';const h=await nativeHarness('ical-calendar');
try{
 const p=await h.boot();const day=await p.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 await p.evaluate(day=>{
  const stamp=day.replaceAll('-','');window.icalFixture={connected:false,calls:[],name:'테스트 루틴',ics:`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:daily-routine\r\nDTSTART:${stamp}T070000\r\nDTEND:${stamp}T073000\r\nRRULE:FREQ=DAILY\r\nSUMMARY:매일 몸풀기\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`};
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{const f=window.icalFixture;f.calls.push({method,force:args.force});
   const status=()=>({configured:f.connected,connected:f.connected,connecting:false,mode:'ical',calendarName:f.name,lastSyncedAt:new Date().toISOString(),lastError:f.lastError||'',oauth:{configured:false,connected:false,connecting:false,lastError:'OAuth 설정을 읽지 못했습니다'}});
   if(method==='google.status')return status();if(method==='google.connect'){if(f.failConnect)throw new Error('테스트 연결 실패 · 기존 연결은 유지됩니다.');f.connected=true;return status();}if(method==='google.disconnect'){f.connected=false;return status();}
   if(method==='google.calendars')return {items:f.connected?[{id:'fixture-ical',summary:f.name,primary:true,accessRole:'reader'}]:[]};
   if(method==='google.events'){if(f.failEvents){f.lastError='테스트 다운로드 실패';throw new Error(f.lastError);}f.lastError='';return {ics:f.failParse?'invalid calendar':f.ics,lastSyncedAt:new Date().toISOString()};}return window.testBridge(method,args);
  };
 },day);
 await p.clock.install();
 await p.locator('.sidebar-settings').click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();
 const settings=p.locator('.google-calendar-settings'),input=settings.getByLabel('비공개 iCal 주소');await input.waitFor();assert.equal(await input.getAttribute('type'),'password');
 assert.equal(await settings.locator('.google-account-setup').getAttribute('open'),null);assert.equal(await settings.getByRole('button',{name:'Google 계정 연결',exact:true}).isVisible(),false);assert.equal(await settings.getByLabel(/OAuth/).count(),0);
 assert.equal(await settings.getByRole('button',{name:'연결',exact:true}).isDisabled(),true);
 await input.fill('https://calendar.google.com/calendar/ical/test/public/basic.ics');assert.equal(await settings.getByRole('button',{name:'연결',exact:true}).isDisabled(),true);
 const help=settings.locator('.google-ical-help');assert.equal(await help.getAttribute('open'),null);await help.locator('summary').click();assert.equal(await help.locator('ol').isVisible(),true);await help.locator('summary').click();
 await input.fill('https://calendar.google.com/calendar/ical/test%40example.test/private-testsecret/basic.ics');assert.equal(await settings.getByRole('button',{name:'연결',exact:true}).isEnabled(),true);
 const inputBox=await input.boundingBox(),connectBox=await settings.getByRole('button',{name:'연결',exact:true}).boundingBox();assert.ok(connectBox.x>=inputBox.x+inputBox.width);assert.ok(Math.abs(connectBox.y-inputBox.y)<2);
 await h.screenshot('ical-disconnected');h.check('Private URL validation gates connection; help folds away and connection button sits beside the input');await settings.getByRole('button',{name:'연결',exact:true}).click();
 await settings.locator('.google-connection-badge.connected').waitFor();await input.waitFor({state:'hidden'});await settings.getByText(/마지막 동기화 ·/).waitFor();assert.equal(await settings.locator('.google-sync-info strong').innerText(),'테스트 루틴');h.check('Connected state replaces the masked input with calendar name, shared live sync time and clear actions');
 await settings.getByRole('button',{name:'지금 동기화',exact:true}).click();assert.ok(await p.evaluate(()=>window.icalFixture.calls.some(c=>c.method==='google.events'&&c.force===true)));
 await settings.getByRole('button',{name:'지금 동기화',exact:true}).waitFor();
 await settings.getByRole('button',{name:'주소 변경',exact:true}).click();await input.waitFor();await p.evaluate(()=>{window.icalFixture.failConnect=true;});await input.fill('https://calendar.google.com/calendar/ical/other%40example.test/private-newsecret/basic.ics');await settings.getByRole('button',{name:'변경',exact:true}).click();await settings.getByRole('alert').filter({hasText:'테스트 연결 실패'}).waitFor();assert.equal(await settings.locator('.google-sync-info strong').innerText(),'테스트 루틴');await settings.getByRole('button',{name:'취소',exact:true}).click();await p.evaluate(()=>{window.icalFixture.failConnect=false;});h.check('Failed address replacement keeps the original connection and reports an actionable error');
 for(const fault of ['failEvents','failParse']){await p.evaluate(fault=>{window.icalFixture[fault]=true;},fault);await settings.getByRole('button',{name:'지금 동기화',exact:true}).click();await settings.getByRole('alert').waitFor();assert.equal(await settings.locator('.google-connection-badge').innerText(),'동기화 확인 필요');await p.evaluate(fault=>{window.icalFixture[fault]=false;},fault);await settings.getByRole('button',{name:'지금 동기화',exact:true}).click();await settings.getByRole('alert').waitFor({state:'hidden'});await settings.locator('.google-connection-badge.connected').waitFor();}
 h.check('Download and ICS parsing failures are visible; manual retry restores successful sync status');
 const count=await p.evaluate(()=>window.icalFixture.calls.filter(c=>c.method==='google.events').length);await p.clock.fastForward(5*60*1000);await p.waitForFunction(count=>window.icalFixture.calls.filter(c=>c.method==='google.events').length>count,count);h.check('Connected calendar refreshes automatically after five minutes');
 await settings.getByRole('button',{name:'지금 동기화',exact:true}).waitFor();await p.waitForFunction(()=>!document.querySelector('.google-calendar-settings[aria-busy="true"]'));
 const disconnect=settings.getByRole('button',{name:'연결 해제',exact:true});assert.notEqual(await disconnect.evaluate(e=>getComputedStyle(e).color),await settings.getByRole('button',{name:'주소 변경',exact:true}).evaluate(e=>getComputedStyle(e).color));
 await p.locator('.settings-dialog').evaluate(e=>e.scrollTop=0);await h.screenshot('ical-settings');
 await p.getByRole('tab',{name:'일반',exact:true}).click();await p.getByRole('button',{name:'Hades 테마',exact:true}).click();const selectedTab=p.getByRole('tab',{name:'캘린더',exact:true});await selectedTab.click();await selectedTab.hover();await p.waitForTimeout(200);
 const tabContrast=await selectedTab.evaluate(e=>{const css=getComputedStyle(e),lum=c=>c.match(/\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0),a=lum(css.color),b=lum(css.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert.ok(tabContrast>=4.5,'Selected calendar tab is readable when hovered in a dark theme');
 await p.locator('.settings-dialog').evaluate(e=>e.scrollTop=0);await h.screenshot('ical-settings-dark');await p.getByRole('button',{name:'설정 닫기'}).click();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();await p.locator('.google-block').filter({hasText:'매일 몸풀기'}).waitFor();assert.equal(await p.locator('.google-block').count(),1);
 await p.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await p.locator('.google-block').filter({hasText:'매일 몸풀기'}).waitFor();assert.equal(await p.locator('.google-block').count(),1);assert.equal((await h.snapshot()).tasks.length,0);
 h.check('Recurring ICS events appear on successive days in Google lane without creating local tasks');
 await p.locator('.google-block').filter({hasText:'매일 몸풀기'}).dblclick();await h.until(d=>d.tasks.length===1);assert.equal((await h.snapshot()).tasks[0].title,'매일 몸풀기');h.check('An ICS occurrence can still be imported as a separate Slate task');
 await p.locator('.sidebar-settings').click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();await settings.getByRole('button',{name:'연결 해제',exact:true}).click();await settings.getByRole('button',{name:'연결',exact:true}).waitFor();
 await p.getByRole('button',{name:'설정 닫기'}).click();await p.locator('.google-block').waitFor({state:'hidden'});assert.equal((await h.snapshot()).tasks.length,1);h.check('Disconnect removes Google overlays and retains imported tasks');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){try{await h.screenshot('failure');await h.close();}catch{}await h.report(e);console.error(e);process.exitCode=1;}
