// Synthetic browser/bridge data only; no production database or accounts.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLATE_PLAYWRIGHT_MODULE||'/Users/mac/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'../../windows/dist');
const server=createServer(async(req,res)=>{try{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(root+path.sep))throw new Error('invalid path');res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;let checks=0;const check=name=>{checks++;console.log('PASS '+name);};
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.SLATE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  for(const mac of [true,false]){
    const page=await browser.newPage({viewport:{width:1280,height:960}}),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.route('https://**/*',route=>route.abort());await page.clock.setFixedTime(new Date('2026-10-09T12:00:00+09:00'));
    await page.addInitScript(mac=>{
      localStorage.setItem('slate.appearance.v1','theme');const stamp='2026-10-09T00:00:00.000Z';
      window.fixture={calls:[],settings:{'ui.language':'ko','ui.theme':mac?'aphrodite':'artemis'},snapshot:{categories:[{id:'inbox',name:'수집함',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[{id:'reference',title:'기준일 테스트',categoryId:'inbox',sectionId:null,notes:'Preserve',sortKey:'a',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:'2026-10-22',ddayEnabled:true,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null}]}};
      if(mac)window.webkit={messageHandlers:{slate:{}}};
      window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
        const f=window.fixture;f.calls.push({method,args:structuredClone(args)});
        if(method==='settings.get')return f.settings[args.key]??null;
        if(method==='settings.set'){f.settings[args.key]=args.value;return true;}
        if(method==='snapshot'||method==='sync.merge')return structuredClone(f.snapshot);
        if(method==='mutation')throw new Error('Display preference must not mutate tasks');
        if(method==='metadata')return {version:'synthetic',pendingCount:0,dataDirectory:'Synthetic only'};
        if(method==='sync.pending')return [];
        if(method==='google.status')return {configured:false,connected:false,connecting:false,lastError:'',mode:'ical',canCreate:false,oauth:{configured:false,connected:false,connecting:false,lastError:''}};
        if(method==='google.calendars'||method==='google.events')return {items:[]};return true;
      };
    },mac);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.locator('.sidebar').waitFor();const nav=page.getByRole('navigation',{name:'주요 화면'}),original=await page.evaluate(()=>structuredClone(window.fixture.snapshot));
    const table=async()=>{await nav.getByRole('button',{name:/^Time Table/}).click();await page.locator('.timetable-date-text').waitFor();};
    const settings=async()=>{await page.keyboard.press(mac?'Meta+,':'Control+,');await page.getByRole('dialog',{name:'설정',exact:true}).waitFor();await page.getByRole('tablist',{name:'설정 메뉴'}).getByRole('tab',{name:'캘린더',exact:true}).click();await page.locator('#calendar-date-format').waitFor();};
    const close=async()=>{await page.getByRole('button',{name:'설정 닫기',exact:true}).click();};
    await table();assert.equal(await page.locator('.timetable-weekday').innerText(),'금요일');const adjacent=await page.locator('.timetable-date-and-weekday').evaluate(group=>{const a=group.querySelector('.timetable-date-text').getBoundingClientRect(),b=group.querySelector('.timetable-weekday').getBoundingClientRect();return {gap:b.left-a.right,sameRow:Math.abs(a.top-b.top)<6,buttons:group.querySelectorAll('button').length};});if(process.env.SLATE_UI_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SLATE_UI_SCREENSHOT_DIR,`calendar-date-${mac?'pink':'dark'}-initial.png`),fullPage:true});assert.ok(adjacent.gap>0&&adjacent.gap<22&&adjacent.sameRow,JSON.stringify(adjacent));assert.equal(adjacent.buttons,0);check(`${mac?'Mac pink':'Windows dark'} weekday is immediately beside the formatted date, not beyond navigation buttons`);
    await settings();assert.equal(await page.locator('#calendar-date-format option').count(),4);assert.equal(await page.locator('#calendar-weekday-format option').count(),2);check('Calendar settings offers automatic, YYYY-MM-DD, MM-DD-YYYY and DD-MM-YYYY with weekday length');
    for(const [format,expected] of [['yyyy-mm-dd','2026-10-09'],['mm-dd-yyyy','10-09-2026'],['dd-mm-yyyy','09-10-2026']]){
      await page.locator('#calendar-date-format').selectOption(format);assert.match(await page.locator('.calendar-date-preview').innerText(),new RegExp(expected+' 금요일'));await close();assert.equal(await page.locator('.timetable-date-text').innerText(),expected);assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-10-09');await settings();
    }
    await page.locator('#calendar-weekday-format').selectOption('short');assert.match(await page.locator('.calendar-date-preview').innerText(),/09-10-2026 금$/);await close();assert.equal(await page.locator('.timetable-weekday').innerText(),'금');check('All explicit formats and weekday length update preview and header immediately while keeping ISO input values');
    await page.getByLabel('시간표 날짜',{exact:true}).fill('2026-12-31');assert.equal(await page.locator('.timetable-date-text').innerText(),'31-12-2026');assert.equal(await page.locator('.timetable-weekday').innerText(),'목');await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();assert.equal(await page.locator('.timetable-date-text').innerText(),'01-01-2027');assert.equal(await page.locator('.timetable-weekday').innerText(),'금');await page.locator('.timetable-date-controls').getByRole('button',{name:'오늘',exact:true}).click();assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-10-09');check('Native date entry, year-boundary navigation and Today retain their actual date semantics');
    await page.getByLabel('시간표 날짜',{exact:true}).click();await page.keyboard.press('Escape');assert.equal(await page.getByLabel('시간표 날짜',{exact:true}).inputValue(),'2026-10-09');check('Formatted date still exposes the native picker and supports harmless dismissal');
    if(process.env.SLATE_UI_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SLATE_UI_SCREENSHOT_DIR,`calendar-date-${mac?'pink':'dark'}.png`),fullPage:true});
    await nav.getByRole('button',{name:/^캘린더/}).click();assert.equal(await page.locator('.selected-date').innerText(),'09-10-2026 금');await page.locator('[data-calendar-day="2026-10-22"]').click();assert.equal(await page.locator('.selected-date').innerText(),'22-10-2026 목');assert.equal(await page.locator('[data-calendar-day="2026-10-22"] .calendar-date-number').innerText(),'22');check('Month selection uses the preferred full date while day cells stay compact');
    await nav.getByRole('button',{name:/^D-Day/}).click();assert.equal(await page.locator('.timeline-values time').innerText(),'22-10-2026');await page.getByRole('tablist',{name:'D-Day 보기'}).getByRole('tab',{name:'캘린더',exact:true}).click();assert.match(await page.locator('.dday-calendar-key small').innerText(),/^22-10-2026/);check('D-Day timeline and its separate calendar both use the date preference');
    await page.reload();await page.locator('.sidebar').waitFor();await table();assert.equal(await page.locator('.timetable-date-text').innerText(),'09-10-2026');assert.equal(await page.locator('.timetable-weekday').innerText(),'금');check('Display settings survive page/app recreation without Keychain or native settings writes');
    await settings();await page.getByRole('tablist',{name:'설정 메뉴'}).getByRole('tab',{name:'일반',exact:true}).click();await page.locator('#ui-language').selectOption('en');await page.getByRole('button',{name:'Close settings',exact:true}).click();assert.equal(await page.locator('.timetable-date-text').innerText(),'09-10-2026');assert.equal(await page.locator('.timetable-weekday').innerText(),'Fri');check('A language change localizes weekdays without changing an explicit date order');
    await page.setViewportSize({width:820,height:680});await page.evaluate(()=>document.documentElement.style.zoom='1.2');const fit=await page.locator('.timetable-date-and-weekday').evaluate(group=>{const a=group.querySelector('.timetable-date-text').getBoundingClientRect(),b=group.querySelector('.timetable-weekday').getBoundingClientRect(),g=group.getBoundingClientRect();return {gap:b.left-a.right,sameRow:Math.abs(a.top-b.top)<8,left:g.left,right:g.right,viewport:innerWidth};});assert.ok(fit.gap<28&&fit.sameRow&&fit.left>=0&&fit.right<=fit.viewport);check('Narrow / zoomed view keeps date and weekday together');
    assert.equal(await page.evaluate(()=>window.fixture.calls.filter(call=>call.method==='mutation'||(call.method.startsWith('settings.')&&call.args.key?.includes('date'))).length),0);assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot),original);assert.deepEqual(errors,[]);check('Date presentation preferences do not mutate tasks, use native settings, or produce page errors');await page.close();
  }
  console.log(`Calendar date UI checks passed: ${checks}; synthetic data only`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
