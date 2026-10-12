// Synthetic bridge/browser checks only. Never opens the user's database or account.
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
    const page=await browser.newPage({viewport:{width:1280,height:850}}),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.route('https://**/*',route=>route.abort());
    await page.addInitScript(mac=>{
      const stamp=new Date().toISOString(),day='2027-11-01';
      window.fixture={calls:[],settings:{'ui.language':'ko'},fail:false,hold:false,snapshot:{categories:[{id:'inbox',name:'수집함',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[{id:'reference',categoryId:'inbox',sectionId:null,title:'기준일 테스트',notes:'원래 메모',sortKey:'a',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:day,ddayEnabled:true,completedAt:null,createdAt:stamp,updatedAt:stamp,deletedAt:null}]}};
      if(mac)window.webkit={messageHandlers:{slate:{}}};
      window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
        const f=window.fixture;f.calls.push({method,args:structuredClone(args)});
        if(method==='settings.get')return f.settings[args.key]??null;
        if(method==='settings.set'){f.settings[args.key]=args.value;return true;}
        if(method==='snapshot'||method==='sync.merge')return structuredClone(f.snapshot);
        if(method==='mutation'){
          if(f.hold)await new Promise(resolve=>f.release=resolve);
          if(f.fail)throw new Error('Synthetic save failure');
          for(const change of args.changes){const rows=f.snapshot[change.entity],index=rows.findIndex(row=>row.id===change.value.id);if(index<0)rows.push(structuredClone(change.value));else rows[index]=structuredClone(change.value);}
          return structuredClone(f.snapshot);
        }
        if(method==='metadata')return {version:'synthetic',pendingCount:0,dataDirectory:'Synthetic only'};
        if(method==='sync.pending')return [];
        if(method==='google.status')return {configured:false,connected:false,connecting:false,lastError:'',mode:'ical',canCreate:false,oauth:{configured:false,connected:false,connecting:false,lastError:''}};
        if(method==='google.calendars'||method==='google.events')return {items:[]};
        return true;
      };
    },mac);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.locator('.sidebar').waitFor();await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^D-Day/}).click();
    const row=page.locator('[data-task-id="reference"]'),menu=page.getByRole('menu'),dialog=page.getByRole('alertdialog'),modifier=mac?'Meta':'Control';
    const original=await page.evaluate(()=>structuredClone(window.fixture.snapshot.tasks[0]));
    assert.equal(await row.locator('.dday-pin,.check-circle').count(),0);assert.equal(await row.locator('.dday-menu-button').count(),1);check(`${mac?'Mac':'Windows'} D-Day has menu but no flag/completion buttons`);
    await row.click();for(const key of [`${modifier}+d`,`${modifier}+k`,'Space'])await page.keyboard.press(key);
    assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot.tasks[0]),original);assert.equal(await page.evaluate(()=>window.fixture.calls.filter(call=>call.method==='mutation').length),0);check('D-Day fast flag/completion keys do not remove or change data');
    await row.click({button:'right'});await menu.waitFor();await menu.getByRole('menuitem',{name:'D-Day에서 제외…',exact:true}).click();await dialog.waitFor();assert.equal(await dialog.getByRole('button',{name:'취소',exact:true}).evaluate(button=>button===document.activeElement),true);await page.keyboard.press('Enter');await dialog.waitFor({state:'hidden'});assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot.tasks[0]),original);check('Right-click removal confirms; default Enter cancels');
    await page.locator('.timeline-track').click({button:'right'});await menu.waitFor();await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});await row.focus();await page.keyboard.press('Shift+F10');await menu.waitFor();await page.keyboard.press('Escape');check('Timeline chart and keyboard context menus work');
    await row.click();await page.keyboard.press('Delete');await dialog.waitFor();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await page.keyboard.press(`${modifier}+Backspace`);await dialog.waitFor();await dialog.getByRole('button',{name:'취소',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot.tasks[0]),original);check('Delete and Command/Control+Backspace require confirmation and keep task');
    await row.locator('.dday-menu-button').click();await menu.getByRole('menuitem',{name:'상세 편집',exact:true}).click();const detail=page.locator('.detail-panel');await detail.waitFor();assert.equal(await detail.locator('.dday-toggle,.check-circle').count(),0);assert.equal(await detail.getByRole('button',{name:/휴지통/}).count(),0);await detail.getByLabel('기준일',{exact:true}).fill('');await dialog.waitFor();await dialog.getByRole('button',{name:'취소',exact:true}).click();assert.equal(await detail.getByLabel('기준일',{exact:true}).inputValue(),original.deadlineDate);await detail.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();check('D-Day detail has no task-only actions and date clearing asks first');
    const request=async()=>{await row.locator('.dday-menu-button').click();await menu.getByRole('menuitem',{name:'D-Day에서 제외…',exact:true}).click();await dialog.waitFor();};
    await request();await page.evaluate(()=>window.fixture.fail=true);await dialog.getByRole('button',{name:'D-Day에서 제외',exact:true}).click();await dialog.getByRole('alert').waitFor();assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot.tasks[0]),original);check('Save failure keeps confirmation open and task intact');
    await page.evaluate(()=>{window.fixture.fail=false;window.fixture.hold=true;});await dialog.getByRole('button',{name:'D-Day에서 제외',exact:true}).click();await page.waitForFunction(()=>!!window.fixture.release);await page.keyboard.press('Escape');assert.equal(await dialog.count(),1);assert.equal(await dialog.getByRole('button',{name:'D-Day에서 제외',exact:true}).isDisabled(),true);await page.evaluate(()=>{window.fixture.hold=false;window.fixture.release();});await dialog.waitFor({state:'hidden'});await row.waitFor({state:'hidden'});
    const removed=await page.evaluate(()=>window.fixture.snapshot.tasks.find(task=>task.id==='reference'));assert.deepEqual(removed,{...original,ddayEnabled:false,updatedAt:removed.updatedAt});check('Confirmed removal changes only membership and update timestamp');
    await page.locator('h1').click();await page.keyboard.press(`${modifier}+z`);await row.waitFor();const restored=await page.evaluate(()=>window.fixture.snapshot.tasks.find(task=>task.id==='reference'));assert.deepEqual(restored,{...original,updatedAt:restored.updatedAt});check('Command/Control+Z restores exact original task/date after retry');
    await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();await row.waitFor();assert.equal(await row.locator('.dday-pin').count(),1);assert.equal(await row.locator('.check-circle').count(),1);assert.deepEqual(errors,[]);check('Regular task views retain task actions; no page errors');await page.close();
  }
  console.log(`D-Day UI checks passed: ${checks.length}; synthetic data only`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
