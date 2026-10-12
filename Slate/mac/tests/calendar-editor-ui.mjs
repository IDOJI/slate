// Synthetic task/bridge fixtures only; never connects a real account or database.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLATE_PLAYWRIGHT_MODULE||'/Users/mac/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'../../windows/dist');
const server=createServer(async(req,res)=>{try{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(root+path.sep))throw new Error('invalid path');res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser,activePage,checks=0;const check=name=>{checks++;console.log('PASS '+name);};
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.SLATE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 for(const mac of [true,false]){
  const page=await browser.newPage({viewport:{width:1380,height:960}}),errors=[];activePage=page;page.on('pageerror',error=>errors.push(error.message));await page.route('https://**/*',route=>route.abort());await page.clock.setFixedTime(new Date('2026-10-09T12:00:00+09:00'));
  await page.addInitScript(mac=>{
   localStorage.setItem('slate.appearance.v1','theme');const stamp='2026-10-09T00:00:00.000Z',day='2026-10-09',task={categoryId:'inbox',sectionId:null,notes:'Keep original notes',sortKey:'a',scheduledDate:day,deadlineDate:'2026-10-22',ddayEnabled:false,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null};
   const initial={categories:[{id:'inbox',name:'수집함',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null},{id:'work',name:'테스트 프로젝트',sortKey:'b',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[{...task,id:'placed',title:'시간 배치 항목',scheduledStartMinute:540,scheduledEndMinute:600},{...task,id:'other',title:'다른 배치 항목',sortKey:'b',scheduledStartMinute:660,scheduledEndMinute:720},{...task,id:'unplaced',title:'미배치 항목',sortKey:'c',scheduledStartMinute:null,scheduledEndMinute:null}]};
   window.fixture={calls:[],snapshot:JSON.parse(localStorage.getItem('synthetic-editor-snapshot')||'null')||initial,settings:{'ui.language':'ko','ui.theme':mac?'aphrodite':'artemis'}};if(mac)window.webkit={messageHandlers:{slate:{}}};
   window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
    const f=window.fixture;f.calls.push({method,args:structuredClone(args)});
    if(method==='settings.get')return f.settings[args.key]??null;
    if(method==='settings.set'){f.settings[args.key]=args.value;return true;}
    if(method==='snapshot'||method==='sync.merge')return structuredClone(f.snapshot);
    if(method==='mutation'){for(const change of args.changes??[]){const rows=f.snapshot[change.entity],index=rows.findIndex(row=>row.id===change.value.id);if(index<0)rows.push(change.value);else rows[index]=change.value;}localStorage.setItem('synthetic-editor-snapshot',JSON.stringify(f.snapshot));return structuredClone(f.snapshot);}
    if(method==='metadata')return {version:'synthetic',pendingCount:0,dataDirectory:'Synthetic only'};
    if(method==='sync.pending')return [];
    if(method==='google.status')return {configured:false,connected:false,connecting:false,lastError:'',mode:'ical',canCreate:false,oauth:{configured:false,connected:false,connecting:false,lastError:''}};
    if(method==='google.calendars'||method==='google.events')return {items:[]};return true;
   };
  },mac);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.locator('.sidebar').waitFor();const nav=page.getByRole('navigation',{name:'주요 화면'}),original=await page.evaluate(()=>structuredClone(window.fixture.snapshot)),modifier=mac?'Meta':'Control';
  const panel=page.locator('.detail-panel'),block=title=>page.locator('.timetable-block:not(.google-block)').filter({has:page.locator('strong',{hasText:title})}),chip=page.locator('.timetable-task-chip').filter({hasText:'미배치 항목'});
  const onePanel=async(title)=>{await panel.waitFor();assert.equal(await panel.count(),1);assert.equal(await panel.getByLabel('할 일 제목 수정',{exact:true}).inputValue(),title);assert.equal(await page.locator('.time-inline-editor,[data-edit-task-id]').count(),0);};
  const close=async()=>{await panel.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();await panel.waitFor({state:'hidden'});};
  const table=async()=>{await nav.getByRole('button',{name:/^Time Table/}).click();await page.locator('.time-table').waitFor();await page.locator('.timetable-scroll').evaluate(element=>element.scrollTop=7*60*1.4);};
  await table();await block('시간 배치 항목').dblclick();await onePanel('시간 배치 항목');check(`${mac?'Mac pink':'Windows dark'} timetable double-click opens one right-side detail editor, never a lower inline editor`);
  await close();await block('시간 배치 항목').click({button:'right'});await onePanel('시간 배치 항목');await close();
  for(const key of ['Enter',`${modifier}+Enter`,'Shift+F10']){await block('시간 배치 항목').focus();await page.keyboard.press(key);await onePanel('시간 배치 항목');await close();}check('Timetable right-click, Enter, modified Enter and keyboard context key all share the same editor');
  await chip.dblclick();await onePanel('미배치 항목');await close();await chip.click({button:'right'});await onePanel('미배치 항목');await close();
  for(const key of ['Enter','Shift+F10']){await chip.focus();await page.keyboard.press(key);await onePanel('미배치 항목');await close();}check('Unplaced planning-list tasks use the same detail editor for pointer and keyboard actions');
  await block('시간 배치 항목').dblclick();await onePanel('시간 배치 항목');await block('다른 배치 항목').click();await onePanel('다른 배치 항목');await block('시간 배치 항목').click();await onePanel('시간 배치 항목');await page.locator('.timetable-date-controls').getByRole('button',{name:'오늘',exact:true}).focus();await page.keyboard.press('Escape');assert.equal(await panel.count(),0);check('Selecting another task replaces the existing detail panel; close and Escape do not create another editor');
  assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot),original);assert.equal(await page.evaluate(()=>window.fixture.calls.filter(call=>call.method==='mutation').length),0);check('Opening, switching and dismissing the editor do not save or change tasks');
  await nav.getByRole('button',{name:/^캘린더/}).click();await page.locator('[data-calendar-day="2026-10-09"]').click();const row=page.locator('.task-row[data-task-id="placed"]');await row.dblclick();await onePanel('시간 배치 항목');await close();await row.click({button:'right'});await onePanel('시간 배치 항목');await close();
  for(const key of ['Enter','Shift+F10']){await row.focus();await page.keyboard.press(key);await onePanel('시간 배치 항목');await close();}assert.match(await page.locator('.workspace-footer').innerText(),/Enter\s+자세히/);check('Month-calendar task rows and footer consistently open details instead of inline editing');
  await table();await block('시간 배치 항목').dblclick();await onePanel('시간 배치 항목');await panel.getByLabel('할 일 제목 수정',{exact:true}).fill('편집한 시간 배치 항목');await panel.getByLabel('메모',{exact:true}).fill('Edited memo; preserve timetable placement');await panel.getByLabel('새 하위 할 일',{exact:true}).fill('체크리스트 항목');await panel.getByLabel('새 하위 할 일',{exact:true}).press('Enter');await panel.getByLabel('카테고리 선택',{exact:true}).selectOption('work');await page.waitForFunction(()=>{const task=window.fixture.snapshot.tasks.find(task=>task.id==='placed');return task.title==='편집한 시간 배치 항목'&&task.categoryId==='work'&&task.notes.includes('체크리스트 항목');});
  const edited=await page.evaluate(()=>window.fixture.snapshot.tasks.find(task=>task.id==='placed')),before=original.tasks.find(task=>task.id==='placed');for(const key of ['id','createdAt','scheduledDate','scheduledStartMinute','scheduledEndMinute','deadlineDate','ddayEnabled','completedAt','deletedAt'])assert.deepEqual(edited[key],before[key],key);assert.match(edited.notes,/Edited memo/);check('Title, memo, checklist and category edits autosave in details and preserve task identity, dates and time placement');
  if(process.env.SLATE_UI_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SLATE_UI_SCREENSHOT_DIR,`calendar-editor-${mac?'pink':'dark'}.png`),fullPage:true});await close();await page.reload();await page.locator('.sidebar').waitFor();await table();await block('편집한 시간 배치 항목').dblclick();await onePanel('편집한 시간 배치 항목');assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot.tasks.find(task=>task.id==='placed')),edited);await close();check('Saved detail edits survive app/page recreation and reopen in the same editor');
  await nav.getByRole('button',{name:/^오늘/}).click();await page.locator('.task-row[data-task-id="placed"]').dblclick();const inline=page.locator('[data-edit-task-id="placed"]');await inline.waitFor();assert.equal(await panel.count(),0);await page.keyboard.press('Escape');check('Regular Today/task-list inline editing remains available outside calendars');
  await table();await page.locator('.timetable-add-task').click();await page.getByRole('dialog',{name:'시간 블록 만들기',exact:true}).waitFor();assert.equal(await panel.count(),0);await page.getByRole('button',{name:'시간 블록 취소',exact:true}).click();assert.equal(await page.locator('.time-inline-editor').count(),0);assert.deepEqual(errors,[]);check('New-task creation retains its separate creation flow; existing-task inline editing never returns and no page errors occur');await page.close();
 }
 console.log(`Calendar editor UI checks passed: ${checks}; synthetic data only`);
}catch(error){if(activePage&&!activePage.isClosed()){console.log(await activePage.evaluate(()=>({heading:document.querySelector('h1')?.textContent,panels:document.querySelectorAll('.detail-panel').length,inline:document.querySelectorAll('[data-edit-task-id]').length,calls:window.fixture.calls.filter(call=>call.method==='mutation'),task:window.fixture.snapshot.tasks.find(task=>task.id==='placed')})));if(process.env.SLATE_UI_SCREENSHOT_DIR)await activePage.screenshot({path:path.join(process.env.SLATE_UI_SCREENSHOT_DIR,'calendar-editor-failure.png'),fullPage:true});}throw error;}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
