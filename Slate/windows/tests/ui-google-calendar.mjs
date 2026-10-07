import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.30';
const h=await nativeHarness('google-calendar');let page;
// Deterministic Google transport fixtures; all Slate mutations use the real native database.
try {
  page=await h.boot();
  await page.evaluate(()=>{
    window.googleFixture={connecting:false,fail:false,pushes:[],eventCalls:[]};
    window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
      const f=window.googleFixture;
      if(method==='google.status')return {configured:!f.unconfigured,accountEmail:'fixture@example.test',connected:!f.unconfigured,connecting:f.connecting,lastError:''};
      if(method==='google.calendars')return {items:[{id:'writer',summary:'내 일정',primary:true,accessRole:'owner'},{id:'reader',summary:'공유 일정',accessRole:'reader'}]};
      if(method==='google.events'){
        f.eventCalls.push(args);if(f.fail)throw new Error('테스트 연결 오류');
        const d=new Date(args.timeMin),day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const time=hour=>new Date(`${day}T${String(hour).padStart(2,'0')}:00:00`).toISOString();
        d.setDate(d.getDate()+1);const tomorrow=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        return {items:[{id:'meeting',summary:'연구 모임 #문자 @오늘 $30',description:'공유된 연구 메모',start:{dateTime:time(9)},end:{dateTime:time(10)}},{id:'short',summary:'15분 상담',start:{dateTime:time(11)},end:{dateTime:new Date(new Date(time(11)).getTime()+15*60000).toISOString()}},{id:'allday',summary:'종일 연구일',start:{date:day},end:{date:tomorrow}}]};
      }
      if(method==='google.push'){f.pushes.push(args);return {id:'fixture-sent'};}
      return window.testBridge(method,args);
    };
  });
  await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();
  await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();
  await page.getByRole('button',{name:'시간표 이전 날짜',exact:true}).click();
  const choice=page.getByRole('combobox',{name:'시간표 Google 캘린더',exact:true});await choice.waitFor();
  const external=page.locator('.google-block').filter({has:page.getByText('연구 모임 #문자 @오늘 $30',{exact:true})});await external.waitFor();assert.equal(await page.locator('.google-block').count(),2);assert.equal(await page.getByRole('button',{name:'종일 연구일 · 가져오기',exact:true}).count(),1);
  assert.equal((await h.snapshot()).tasks.length,0);h.check('Google timed and all-day fixtures appear as separate overlays without creating local tasks');
  await external.getByRole('button',{name:'할 일로 가져오기',exact:true}).click();
  const data=await h.until(d=>d.tasks.length===1),imported=data.tasks[0];assert.equal(imported.title,'연구 모임 #문자 @오늘 $30');assert.equal(imported.scheduledStartMinute,540);assert.equal(imported.scheduledEndMinute,600);assert.equal(imported.categoryId,'inbox');assert(!imported.ddayEnabled);assert(imported.notes.includes('공유된 연구 메모'));assert.equal(data.categories.length,1);
  h.check('Import converts a selected Google event to a real persisted time block and preserves literal metadata characters');
  await external.getByRole('button',{name:'할 일로 가져오기',exact:true}).click();assert.equal((await h.snapshot()).tasks.length,1);h.check('Importing the same Google occurrence again does not create a duplicate');
  await page.getByRole('button',{name:'종일 연구일 · 가져오기',exact:true}).click();const both=await h.until(d=>d.tasks.length===2),allDay=both.tasks.find(t=>t.title==='종일 연구일');assert.equal(allDay.scheduledStartMinute,null);assert.equal(allDay.scheduledEndMinute,null);assert.equal(allDay.scheduledDate,imported.scheduledDate);h.check('An all-day Google event becomes a dated task in the unplaced list');
  assert.equal(await page.getByRole('button',{name:'Google로 보내기',exact:true}).count(),0);h.check('Owner calendars are read-only: there is no outgoing event button');
  const short=page.locator('.google-block').filter({has:page.getByText('15분 상담',{exact:true})});await short.focus();await page.keyboard.press('Enter');const afterShort=await h.until(d=>d.tasks.length===3),shortTask=afterShort.tasks.find(t=>t.title==='15분 상담');assert.equal(shortTask.scheduledStartMinute,660);assert.equal(shortTask.scheduledEndMinute,675);await short.dblclick();assert.equal((await h.snapshot()).tasks.length,3);h.check('Short Google events can be imported with Enter or a double click without duplicate tasks');
  await choice.selectOption('reader');await page.waitForFunction(()=>document.querySelector('[aria-label="시간표 Google 캘린더"]').value==='reader'&&!document.querySelector('[aria-label="시간표 Google 캘린더"]').disabled);assert.equal(await page.getByRole('button',{name:'Google로 보내기',exact:true}).count(),0);assert.equal(await h.call('settings.get',{key:'google.calendarId'}),'reader');h.check('Read-only calendars hide sending and the calendar selection is saved through the native settings store');
  await page.locator('.timetable-scroll').evaluate(e=>e.scrollTop=7*60*1.4);await h.screenshot('google-time-table');
  const localBefore=await h.snapshot();await page.evaluate(()=>window.googleFixture.fail=true);await page.getByRole('button',{name:'새로고침',exact:true}).click();await page.getByRole('alert').filter({hasText:'테스트 연결 오류'}).waitFor();assert.equal(await page.locator('.google-block').count(),0);assert.deepEqual(await h.snapshot(),localBefore);h.check('Google loading errors clear stale overlays and leave saved local tasks unchanged');
  await page.evaluate(()=>{window.googleFixture.fail=false;window.googleFixture.connecting=true;});await page.getByRole('button',{name:'새로고침',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[aria-label="시간표 Google 캘린더"]')?.disabled||!document.querySelector('[aria-label="시간표 Google 캘린더"]'));assert.equal(await page.locator('.google-block').count(),0);assert.equal(await page.getByRole('button',{name:'Google로 보내기',exact:true}).count(),0);h.check('Reconnecting an account suspends old-account overlays and outgoing event actions');
  await page.evaluate(()=>window.googleFixture.connecting=false);
  await page.getByRole('button',{name:'테마 설정',exact:true}).click();await page.getByRole('tab',{name:'캘린더',exact:true}).click();
  const settings=page.locator('.google-calendar-settings');await settings.getByText('fixture@example.test · 연결됨 ✓',{exact:true}).waitFor();
  assert.equal(await settings.locator('input').count(),0);await settings.getByRole('combobox',{name:'Google 캘린더 선택'}).selectOption('writer');
  await page.waitForFunction(async()=>await window.testBridge('settings.get',{key:'google.calendarId'})==='writer');
  assert.equal(await h.call('settings.get',{key:'google.calendarId'}),'writer');
  await h.screenshot('simple-readonly-google-settings');h.check('Settings show account and calendar selection without client ID or secret inputs');
  await page.getByRole('button',{name:'설정 닫기'}).click();await page.evaluate(()=>window.googleFixture.unconfigured=true);
  await page.getByRole('button',{name:'테마 설정',exact:true}).click();await page.getByRole('tab',{name:'캘린더',exact:true}).click();
  assert.equal(await settings.getByRole('button',{name:'G · Google 계정 연결',exact:true}).isDisabled(),true);
  await settings.getByText(/이 버전에는 Google 계정 연결 설정이 아직 준비되지/).waitFor();h.check('An unconfigured build gives a clear explanation instead of requesting credentials');
  await page.getByRole('button',{name:'설정 닫기'}).click();
  await h.close();page=await h.boot();assert.equal(await h.call('settings.get',{key:'google.calendarId'}),'writer');assert.equal((await h.snapshot()).tasks.length,3);h.check('Imported tasks and the selected calendar survive an actual EXE restart');
  await h.close();assert.deepEqual(h.errors,[]);h.check('No React or JavaScript runtime errors');await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);process.stderr.write(`${error.stack}\n`);try{await h.close();}catch{}process.exitCode=1;}
