// Shared timetable UI with an isolated Mac bridge. No real task/account writes.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLATE_PLAYWRIGHT_MODULE||'/Users/mac/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'../../windows/dist');
const server=createServer(async(req,res)=>{try{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(root+path.sep))throw new Error('Invalid path');res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;const errors=[],checks=[];
const check=name=>{checks.push(name);process.stdout.write(`PASS ${name}\n`);};
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.SLATE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:1380,height:960},reducedMotion:'reduce'}),page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));await page.route('https://**/*',route=>route.abort());
  await page.addInitScript(()=>{
    const d=new Date(),day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,stamp=d.toISOString();
    const time=m=>{const at=new Date(`${day}T00:00:00`);at.setMinutes(m);return at.toISOString();};
    const task={categoryId:'inbox',sectionId:null,notes:'Preserved notes',scheduledDate:day,deadlineDate:null,ddayEnabled:false,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null};
    window.fixture={day,calls:[],settings:{},events:[{id:'google-fixture',etag:'v1',summary:'테스트 Google 일정',start:{dateTime:time(540)},end:{dateTime:time(600)}}],snapshot:{categories:[{id:'inbox',name:'수집함',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[{...task,id:'placed-a',sortKey:'a',title:'겹친 할일 A',scheduledStartMinute:660,scheduledEndMinute:720},{...task,id:'placed-b',sortKey:'b',title:'겹친 할일 B',scheduledStartMinute:675,scheduledEndMinute:720},{...task,id:'unplaced',sortKey:'c',title:'미배치 테스트 할일',scheduledStartMinute:null,scheduledEndMinute:null}]}};
    window.webkit={messageHandlers:{slate:{postMessage:async({id,method,args={}})=>{
      const f=window.fixture;f.calls.push({method,args});let result;
      if(method==='settings.get')result=f.settings[args.key]??null;
      else if(method==='settings.set'){f.settings[args.key]=args.value;result=true;}
      else if(method==='mutation'){for(const change of args.changes??[]){const rows=f.snapshot[change.entity],index=rows?.findIndex(row=>row.id===change.value.id);if(index>=0)rows[index]=change.value;else rows?.push(change.value);}result=structuredClone(f.snapshot);}
      else if(method==='snapshot'||method==='sync.merge')result=structuredClone(f.snapshot);
      else if(method==='sync.pending')result=[];
      else if(method==='metadata')result={version:'test',pendingCount:0,dataDirectory:'Synthetic fixture'};
      else if(method==='google.status')result={configured:true,connected:true,connecting:false,lastError:'',mode:'oauth',canCreate:true,oauth:{configured:true,connected:true,connecting:false,lastError:''}};
      else if(method==='google.calendars')result={items:[{id:'fixture-calendar',summary:'테스트 캘린더',primary:true,accessRole:'owner'}]};
      else if(method==='google.events')result={items:structuredClone(f.events)};
      else if(method==='google.update'){const e=f.events.find(event=>event.id===args.eventId);if(args.changes.start)e.start={dateTime:args.changes.start};if(args.changes.end)e.end={dateTime:args.changes.end};e.etag+='x';result=structuredClone(e);}
      else result=true;return {id,result};
    }}}};
  });
  const enter=async()=>{await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();await page.locator('.timetable-lane-divider').waitFor();await page.locator('.google-block').waitFor();await page.locator('.timetable-scroll').evaluate(e=>{e.scrollTop=7*60*1.4;});};
  const split=()=>page.locator('.timetable-lane-divider');
  const ratio=()=>split().evaluate(e=>Number(e.getAttribute('aria-valuenow'))/100);
  const geometry=()=>page.evaluate(()=>{
    const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height,right:r.right};};
    const grid=document.querySelector('.timetable-grid'),header=document.querySelector('.timetable-column-headings'),divider=document.querySelector('.timetable-lane-divider'),scale=box(grid).width/parseFloat(getComputedStyle(grid).width);
    return {scale,grid:box(grid),header:box(header),headingSplit:box(header.children[1]).left,bodySplit:box(grid).left+parseFloat(getComputedStyle(grid,'::after').left)*scale,divider:box(divider),slot:box(grid.querySelector('.timetable-slot')),google:box(grid.querySelector('.google-block')),tasks:[...grid.querySelectorAll('.timetable-block:not(.google-block)')].map(box)};
  });
  const aligned=async()=>{
    // ResizeObserver measures scrollbar width on its next layout delivery.
    await page.waitForFunction(()=>{const h=document.querySelector('.timetable-column-headings').getBoundingClientRect(),g=document.querySelector('.timetable-grid').getBoundingClientRect();return Math.abs(h.left-g.left)<1&&Math.abs(h.width-g.width)<1;});
    const g=await geometry(),r=await ratio();
    assert.ok(Math.abs(g.headingSplit-g.bodySplit)<1,`Header/body boundary: ${JSON.stringify(g)}`);assert.ok(Math.abs(g.divider.left+g.divider.width/2-g.bodySplit)<1,'Hit target/body boundary');
    assert.ok(Math.abs(g.slot.left-g.bodySplit)<1,'Task creation area');assert.ok(Math.abs(g.slot.right-g.grid.right)<1,'Task lane right edge');
    assert.ok(Math.abs(g.google.left-g.grid.left-4*g.scale)<1);assert.ok(Math.abs(g.google.right-g.bodySplit+4*g.scale)<1);
    for(const task of g.tasks){assert.ok(task.left>=g.bodySplit+3);assert.ok(task.right<=g.grid.right-3);}
    assert.ok(Math.abs((g.headingSplit-g.grid.left)/g.grid.width-r)<0.006);
    return g;
  };
  const dragSplit=async(r,body=false)=>{
    const g=await geometry(),y=body?g.divider.top+Math.min(200,g.divider.height/2):g.divider.top+20;
    await page.mouse.move(g.divider.left+g.divider.width/2,y);await page.mouse.down();await page.mouse.move(g.grid.left+g.grid.width*r,y,{steps:10});await page.mouse.up();
    await page.waitForFunction(expected=>Number(document.querySelector('.timetable-lane-divider').getAttribute('aria-valuenow'))===expected,Math.round(Math.max(.2,Math.min(.8,r))*100));await aligned();
  };
  const rail=()=>page.locator('.timetable-toggle-list');
  const checkRail=async(collapsed)=>{
    assert.equal(await rail().count(),1);assert.equal(await page.locator('.timetable-toolbar .timetable-toggle-list').count(),0);
    assert.equal(await rail().getAttribute('aria-expanded'),String(!collapsed));assert.equal(await rail().getAttribute('aria-controls'),'timetable-task-panel');
    assert.equal(await rail().getAttribute('aria-label'),collapsed?'할 일 펼치기':'할 일 접기');assert.equal(await rail().getAttribute('title'),collapsed?'할 일 펼치기':'할 일 접기');
    assert.equal(await rail().textContent(),collapsed?'›':'‹');assert.equal(await page.locator('#timetable-task-panel').isVisible(),!collapsed);
    const g=await page.evaluate(()=>{
      const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const button=document.querySelector('.timetable-toggle-list'),b=box(button),scale=b.width/parseFloat(getComputedStyle(button).width);
      return {button:b,scale,day:box(document.querySelector('.timetable-day')),axis:box(document.querySelector('.timetable-hours-axis')),shell:box(document.querySelector('.timetable-day-shell'))};
    });
    assert.ok(Math.abs(g.button.width-22*g.scale)<1,'Slim 22px rail');assert.ok(g.button.height>200*g.scale,'Full-height hit target');
    assert.ok(Math.abs(g.button.top-g.day.top)<1);assert.ok(Math.abs(g.button.bottom-g.day.bottom)<1,'Rail spans heading and scrolling body');
    assert.ok(Math.abs(g.button.right+4*g.scale-g.axis.left)<1,'Rail sits immediately left of time axis');
    assert.ok(g.button.left>=g.shell.left&&g.button.right<=g.shell.right);
    assert.equal(await page.locator('.timetable-toolbar .timetable-jump-now').count(),1);
    return g;
  };
  await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.locator('.sidebar').waitFor();await enter();
  assert.equal(await ratio(),.5);await aligned();check('Header, grid, divider, creation slots and overlapping blocks align at the default split');
  await dragSplit(.32);await dragSplit(.71,true);check('Header and body divider both drag and resize Google/task content together');
  await page.reload();await enter();assert.equal(await ratio(),.71);await aligned();check('Chosen ratio survives page/app recreation without native credential or task writes');
  assert.equal(await page.evaluate(()=>window.fixture.calls.filter(c=>c.method==='mutation'||c.method==='google.update').length),0);
  const initialRail=await checkRail(false),beforeToggle=await page.evaluate(()=>({date:document.querySelector('input[aria-label="시간표 날짜"]').value,scroll:document.querySelector('.timetable-scroll').scrollTop,filter:document.querySelector('.timetable-list-filter button[aria-pressed="true"]').textContent}));
  await rail().click({position:{x:11,y:initialRail.button.height-20}});await aligned();await checkRail(true);
  assert.equal(await ratio(),.71);assert.deepEqual(await page.evaluate(()=>({date:document.querySelector('input[aria-label="시간표 날짜"]').value,scroll:document.querySelector('.timetable-scroll').scrollTop,filter:document.querySelector('.timetable-list-filter button[aria-pressed="true"]').textContent})),beforeToggle);
  check('One slim full-height collapse/expand rail beside the time axis preserves date, filter, scroll and lane ratio');
  await page.reload();await enter();await checkRail(true);assert.equal(await ratio(),.71);await rail().focus();await page.keyboard.press('Enter');await checkRail(false);await aligned();
  await page.keyboard.press('Space');await checkRail(true);await page.keyboard.press('Space');await checkRail(false);await aligned();
  assert.equal(await page.evaluate(()=>window.fixture.calls.filter(c=>c.method==='mutation'||c.method==='google.update').length),0);
  check('Collapse survives recreation; Enter and Space toggle with accessible names and no task/calendar writes');
  const oldRailTop=(await checkRail(false)).button.top;await page.locator('.timetable-jump-now').click();
  await page.waitForFunction(()=>{const s=document.querySelector('.timetable-scroll'),d=new Date(),expected=Math.min(s.scrollHeight-s.clientHeight,Math.max(0,(d.getHours()*60+d.getMinutes())*1.4-s.clientHeight/3));return Math.abs(s.scrollTop-expected)<2;});
  assert.equal((await checkRail(false)).button.top,oldRailTop);await page.locator('.timetable-scroll').evaluate(e=>{e.scrollTop=7*60*1.4;});
  check('Current time remains a separate toolbar action; the long rail stays fixed when the grid scrolls');
  await page.addStyleTag({content:'.timetable-scroll::-webkit-scrollbar{width:17px}.timetable-scroll{overflow-y:scroll!important}'});await aligned();
  for(const viewport of [{width:1050,height:750},{width:780,height:700},{width:690,height:720},{width:1380,height:960}]){await page.setViewportSize(viewport);await aligned();await checkRail(false);}
  await page.evaluate(()=>{document.body.style.zoom='1.5';});await aligned();await checkRail(false);await page.evaluate(()=>{document.body.style.zoom='1';});await aligned();check('Real scrollbar gutter, narrow/desktop resizing, zoom and planning-panel collapse keep the rail and split aligned');
  await dragSplit(-.5);assert.equal(await ratio(),.2);await dragSplit(1.5);assert.equal(await ratio(),.8);
  await split().focus();await page.keyboard.press('Home');assert.equal(await ratio(),.2);await page.keyboard.press('End');assert.equal(await ratio(),.8);await page.keyboard.press('ArrowLeft');assert.equal(await ratio(),.78);await page.keyboard.press('Shift+ArrowLeft');assert.equal(await ratio(),.68);
  const before=await ratio(),g=await geometry();await page.mouse.move(g.divider.left+6,g.divider.top+20);await page.mouse.down();await page.mouse.move(g.grid.left+g.grid.width*.4,g.divider.top+20,{steps:8});await page.keyboard.press('Escape');await page.mouse.up();assert.equal(await ratio(),before);assert.equal(await page.evaluate(()=>Number(localStorage.getItem('slate.timetable.laneSplit.v1'))),before);
  await split().dblclick({position:{x:6,y:20}});assert.equal(await ratio(),.5);check('Minimum widths, keyboard controls, Escape cancellation and double-click equal-width reset work');
  for(const cancellation of ['pointercancel','capture-loss','blur']){
    await split().evaluate(e=>e.addEventListener('pointerdown',event=>{window.fixture.splitPointerId=event.pointerId;},{once:true}));
    const g=await geometry();await page.mouse.move(g.divider.left+6,g.divider.top+20);await page.mouse.down();await page.mouse.move(g.grid.left+g.grid.width*.35,g.divider.top+20,{steps:5});
    await split().evaluate((e,kind)=>{const pointerId=window.fixture.splitPointerId;if(kind==='pointercancel')e.dispatchEvent(new PointerEvent('pointercancel',{pointerId,bubbles:true}));else if(kind==='capture-loss')e.releasePointerCapture(pointerId);else window.dispatchEvent(new Event('blur'));},cancellation);
    await page.mouse.move(g.grid.left+g.grid.width*.35+1,g.divider.top+20);
    await page.mouse.up();assert.equal(await ratio(),.5,cancellation);assert.equal(await page.locator('.time-table.is-splitting').count(),0);
  }
  check('Pointer cancellation, capture loss and app focus loss restore the last committed widths');
  await dragSplit(.7);await page.locator('.timetable-scroll').evaluate(e=>{e.scrollTop=7*60*1.4;});
  const dragTask=async(r)=>{const chip=await page.locator('.timetable-task-chip').filter({hasText:'미배치 테스트 할일'}).boundingBox();await page.mouse.move(chip.x+15,chip.y+15);await page.mouse.down();await page.locator('.time-table .inline-error').waitFor({state:'hidden'});const g=await geometry();await page.mouse.move(g.grid.left+g.grid.width*r,g.grid.top+510*1.4+2,{steps:10});await page.mouse.up();};
  await dragTask(.6);assert.equal(await page.evaluate(()=>window.fixture.snapshot.tasks.find(t=>t.id==='unplaced').scheduledStartMinute),null);
  await dragTask(.82);await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='unplaced').scheduledStartMinute===510);assert.equal(await page.evaluate(()=>window.fixture.snapshot.tasks.find(t=>t.id==='unplaced').notes),'Preserved notes');
  const gb=await page.locator('.google-block').boundingBox(),gg=await geometry();await page.mouse.move(gb.x+12,gb.y+12);await page.mouse.down();await page.mouse.move(gg.grid.left+gg.grid.width*.62,gg.grid.top+615*1.4+12,{steps:10});await page.mouse.up();await page.waitForFunction(()=>window.fixture.calls.some(c=>c.method==='google.update'));
  const edit=await page.evaluate(()=>window.fixture.calls.find(c=>c.method==='google.update').args);assert.equal(new Date(edit.changes.start).getHours()*60+new Date(edit.changes.start).getMinutes(),615);check('Task drops reject the resized Google lane; task and editable Google dragging use the new boundary');
  const tb=page.locator('.timetable-block').filter({hasText:'미배치 테스트 할일'});await tb.getByRole('button',{name:'미배치 테스트 할일 종료 시간 조절'}).focus();await page.keyboard.press('ArrowDown');await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='unplaced').scheduledEndMinute===555);await aligned();check('Existing block end-time adjustment and independent overlap columns remain functional');
  // Timetable intentionally suppresses clicks for 350ms after a task drag.
  await page.waitForTimeout(400);
  const ga=await geometry();await page.mouse.move(ga.divider.left+6,ga.divider.top+20);await page.mouse.down();await page.mouse.move(ga.grid.left+ga.grid.width*.35,ga.divider.top+20,{steps:5});await page.getByRole('button',{name:'시간표 다음 날짜',exact:true}).evaluate(e=>e.click());await page.waitForFunction(()=>document.querySelector('input[aria-label="시간표 날짜"]').value!==window.fixture.day&&!document.querySelector('.time-table.is-splitting'));await page.mouse.up();assert.equal(await ratio(),.7);check('Changing dates cancels an unfinished divider gesture without leaving capture or resize state behind');
  await page.getByRole('button',{name:'시간표 이전 날짜',exact:true}).click();await page.locator('.google-block').waitFor();await aligned();
  if(process.env.SLATE_UI_SCREENSHOT)await page.screenshot({path:process.env.SLATE_UI_SCREENSHOT});
  assert.deepEqual(errors,[]);process.stdout.write(`${checks.length} UI checks passed\n`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
