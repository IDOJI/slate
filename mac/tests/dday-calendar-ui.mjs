// Synthetic data only: never reads the user's database, credentials or Google account.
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
let browser;const checks=[];
const check=name=>{checks.push(name);console.log('PASS '+name);};
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.SLATE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  for(const mac of [true,false]){
    const page=await browser.newPage({viewport:{width:1280,height:960}}),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.route('https://**/*',route=>route.abort());
    await page.clock.setFixedTime(new Date('2026-10-09T12:00:00+09:00'));
    await page.addInitScript(mac=>{
      localStorage.setItem('slate.appearance.v1','theme');
      const stamp='2026-10-09T00:00:00.000Z',category=(id,name)=>({id,name,sortKey:id,createdAt:stamp,updatedAt:stamp,deletedAt:null});
      const task=(id,title,deadlineDate,categoryId='inbox',ddayEnabled=true)=>({id,title,categoryId,sectionId:null,notes:'Preserve original',sortKey:id,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate,ddayEnabled,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null});
      window.fixture={calls:[],settings:{'ui.language':'ko','ui.theme':mac?'apollo':'artemis'},snapshot:{categories:[category('inbox','수집함'),category('project','별도 프로젝트')],sections:[],tasks:[task('future-a','기준일 A','2026-10-22'),task('future-b','기준일 B','2026-10-27'),task('past','지난 기준일','2026-10-01'),task('today','오늘 기준일','2026-10-09'),task('long','장기 기준일','2027-09-29','project'),task('regular','일반 할 일','2026-10-22','inbox',false)]}};
      if(mac)window.webkit={messageHandlers:{slate:{}}};
      window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
        const f=window.fixture;f.calls.push({method,args:structuredClone(args)});
        if(method==='settings.get')return f.settings[args.key]??null;
        if(method==='settings.set'){f.settings[args.key]=args.value;return true;}
        if(method==='snapshot'||method==='sync.merge')return structuredClone(f.snapshot);
        if(method==='mutation')throw new Error('Calendar presentation must not mutate tasks');
        if(method==='metadata')return {version:'synthetic',pendingCount:0,dataDirectory:'Synthetic only'};
        if(method==='sync.pending')return [];
        if(method==='google.status')return {configured:false,connected:false,connecting:false,lastError:'',mode:'ical',canCreate:false,oauth:{configured:false,connected:false,connecting:false,lastError:''}};
        if(method==='google.calendars'||method==='google.events')return {items:[]};
        return true;
      };
    },mac);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.locator('.sidebar').waitFor();
    const nav=page.getByRole('navigation',{name:'주요 화면'}),tabs=page.getByRole('tablist',{name:'D-Day 보기'}),calendar=page.getByRole('region',{name:'D-Day 전용 캘린더'});
    await nav.getByRole('button',{name:/^D-Day/}).click();assert.deepEqual(await tabs.getByRole('tab').allTextContents(),['타임라인','프로젝트 마감일','캘린더']);assert.equal(await tabs.getByRole('tab',{name:'타임라인',exact:true}).getAttribute('aria-selected'),'true');
    await tabs.getByRole('tab',{name:'캘린더',exact:true}).click();await page.locator('.dday-calendar').waitFor();check(`${mac?'Mac light':'Windows dark'} has independent Timeline / Calendar D-Day tabs`);
    const before=await page.evaluate(()=>structuredClone(window.fixture.snapshot));assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),mac?'apollo':'artemis');
    assert.equal(await page.locator('[data-dday-bar="regular"]').count(),0);assert.equal(await page.locator('.dday-calendar .check-circle,.dday-calendar .dday-pin,.dday-calendar .month-calendar,.dday-calendar .google-calendar').count(),0);assert.equal(await page.locator('.dday-calendar-week').count(),5);check('Only D-Day references appear, with no ordinary task or Google calendar controls');
    const segments=await page.locator('[data-dday-bar="future-a"]').evaluateAll(bars=>bars.map(bar=>[bar.dataset.rangeStart,bar.dataset.rangeEnd,bar.style.gridColumn]));
    assert.deepEqual(segments,[['2026-10-09','2026-10-11','5 / span 3'],['2026-10-12','2026-10-18','1 / span 7'],['2026-10-19','2026-10-22','1 / span 4']]);assert.equal(await page.locator('[data-dday-bar="today"]').count(),1);assert.equal(await page.locator('[data-dday-bar="past"]').first().getAttribute('data-range-start'),'2026-10-01');assert.equal(await page.locator('[data-dday-bar="past"].past').count(),2);check('Horizontal bars span every inclusive date, continue by week, and distinguish past / today');
    const colors=await page.locator('.dday-calendar-key').evaluateAll(keys=>keys.map(key=>key.style.getPropertyValue('--dday-item-color')));assert.equal(new Set(colors).size,5);const originalColor=await page.locator('[data-dday-bar="future-a"]').first().evaluate(bar=>bar.style.getPropertyValue('--dday-item-color'));
    await page.getByRole('tablist',{name:'타임라인 그룹'}).getByRole('tab',{name:/^수집함/}).click();assert.equal(await page.locator('[data-dday-bar="long"]').count(),0);assert.equal(await page.locator('[data-dday-bar="future-a"]').first().evaluate(bar=>bar.style.getPropertyValue('--dday-item-color')),originalColor);await page.getByRole('tablist',{name:'타임라인 그룹'}).getByRole('tab',{name:/^전체/}).click();check('Same-category references have distinct colors; filtering keeps the colors');
    await page.getByRole('button',{name:'D-Day 다음 달',exact:true}).click();assert.match(await page.locator('.dday-calendar-toolbar h2').innerText(),/11월/);assert.equal(await page.locator('[data-dday-bar="long"]').count(),6);assert.equal(await page.locator('[data-dday-bar="future-a"]').count(),0);
    await page.getByRole('button',{name:'D-Day 이전 달',exact:true}).click();assert.equal(await page.locator('[data-dday-bar="future-a"]').first().evaluate(bar=>bar.style.getPropertyValue('--dday-item-color')),originalColor);
    await page.getByRole('button',{name:'장기 기준일 기준일 달로 이동',exact:true}).click();assert.match(await page.locator('.dday-calendar-toolbar h2').innerText(),/2027년 9월/);assert.equal(await page.locator('[data-dday-bar="long"].contains-deadline').count(),1);await page.locator('.dday-calendar-toolbar').getByRole('button',{name:'오늘',exact:true}).click();check('Month navigation, long periods, deadline jump and Today work without changing data');
    await page.locator('[data-dday-bar="future-a"]').first().click();const detail=page.locator('.detail-panel');await detail.waitFor();assert.equal(await detail.locator('.dday-toggle,.check-circle').count(),0);assert.equal(await detail.getByLabel('기준일',{exact:true}).inputValue(),'2026-10-22');await detail.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();check('Bar click opens the safe D-Day detail panel');
    const bar=page.locator('[data-dday-bar="future-a"]').first(),menu=page.getByRole('menu');await bar.click({button:'right'});await menu.waitFor();await menu.getByRole('menuitem',{name:'D-Day에서 제외…',exact:true}).click();const dialog=page.getByRole('alertdialog');await dialog.waitFor();assert.equal(await dialog.getByRole('button',{name:'취소',exact:true}).evaluate(button=>button===document.activeElement),true);await page.keyboard.press('Enter');await dialog.waitFor({state:'hidden'});await bar.focus();await page.keyboard.press('Shift+F10');await menu.waitFor();await page.keyboard.press('Escape');check('Right-click / Shift+F10 reuse confirmed removal; default Enter cancels safely');
    await menu.waitFor({state:'hidden'});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await tabs.getByRole('tab',{name:'캘린더',exact:true}).focus();await page.keyboard.press('Home');await page.waitForFunction(()=>document.querySelector('#dday-timeline-tab').getAttribute('aria-selected')==='true');assert.equal(await page.locator('.dday-calendar').count(),0);assert.equal(await tabs.getByRole('tab',{name:'타임라인',exact:true}).evaluate(tab=>tab===document.activeElement),true);await page.keyboard.press('End');await page.locator('.dday-calendar').waitFor();check('Keyboard view tabs switch safely');
    await nav.getByRole('button',{name:/^캘린더/}).click();assert.equal(await page.locator('.dday-calendar').count(),0);assert.equal(await page.locator('.month-calendar').count(),1);await nav.getByRole('button',{name:/^D-Day/}).click();await page.locator('.dday-calendar').waitFor();assert.equal(await tabs.getByRole('tab',{name:'캘린더',exact:true}).getAttribute('aria-selected'),'true');check('The ordinary Calendar stays separate and D-Day view preference persists across navigation');
    await page.reload();await page.locator('.sidebar').waitFor();await nav.getByRole('button',{name:/^D-Day/}).click();await page.locator('.dday-calendar').waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('slate.dday.display.v1')),'calendar');check('Device-local display preference survives reload');
    const geometry=await page.locator('[data-dday-bar="future-a"]').nth(1).evaluate(bar=>{const b=bar.getBoundingClientRect(),grid=bar.parentElement.getBoundingClientRect();return {width:b.width,gridWidth:grid.width,left:b.left-grid.left,right:grid.right-b.right};});assert.ok(Math.abs(geometry.width-(geometry.gridWidth-4))<1);assert.ok(Math.abs(geometry.left-2)<1&&Math.abs(geometry.right-2)<1);check('Full-week bar edges align with the seven-day calendar grid');
    if(process.env.SLATE_UI_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SLATE_UI_SCREENSHOT_DIR,`dday-calendar-${mac?'light':'dark'}.png`),fullPage:true});
    await page.setViewportSize({width:820,height:680});await page.evaluate(()=>document.documentElement.style.zoom='1.15');assert.equal(await page.locator('[data-dday-bar="future-a"]').count(),3);const scroll=await page.locator('.dday-calendar-scroll').evaluate(element=>({width:element.clientWidth,content:element.scrollWidth}));assert.ok(scroll.content>=scroll.width);assert.equal(await tabs.getByRole('tab',{name:'캘린더',exact:true}).isVisible(),true);check('Narrow / zoomed layout retains view controls and horizontally scrollable bars');
    assert.equal(await page.evaluate(()=>window.fixture.calls.filter(call=>call.method==='mutation').length),0);assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot),before);assert.deepEqual(errors,[]);check('Presentation, filters and canceled removal make no task writes and produce no page errors');await page.close();
  }
  console.log(`D-Day calendar UI checks passed: ${checks.length}; synthetic data only`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
