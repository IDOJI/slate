import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLATE_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(import.meta.dirname,'..');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export async function nativeHarness(label){
  const run=path.join(root,'tests',`browser-run-${label}-${new Date().toISOString().replace(/[:.]/g,'-')}`);await mkdir(run,{recursive:true});
  let native,browser,page;const errors=[],checks=[];
  const call=(method,args={})=>page.evaluate(({method,args})=>window.testBridge(method,args),{method,args});
  async function boot(){
    native=spawn(path.join(root,process.env.SLATE_UI_RELEASE||'release-v0.2','Slate.exe'),['--ui-test',run],{cwd:root,windowsHide:true,stdio:'ignore'});
    let endpoint;const deadline=Date.now()+60000;
    while(Date.now()<deadline&&native.exitCode===null){try{endpoint=await(await fetch('http://127.0.0.1:19371/json/version',{signal:AbortSignal.timeout(1000)})).json();break;}catch{await wait(250);}}
    assert(endpoint,'Native endpoint must start');browser=await chromium.connectOverCDP(endpoint.webSocketDebuggerUrl);
    for(let i=0;i<100;i++){page=browser.contexts()[0]?.pages().find(p=>p.url().includes('slate.local'));if(page)break;await wait(200);}
    assert(page);page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
    await page.getByRole('heading',{name:'오늘',exact:true}).waitFor();await page.waitForFunction(()=>!document.body.innerText.includes('하루를 불러오고'));
    await page.evaluate(()=>{window.testBridge=(method,args={})=>new Promise((resolve,reject)=>{const id=`ui-${crypto.randomUUID()}`;const handler=event=>{if(event.data.id!==id)return;window.chrome.webview.removeEventListener('message',handler);event.data.error?reject(new Error(event.data.error)):resolve(event.data.result);};window.chrome.webview.addEventListener('message',handler);window.chrome.webview.postMessage({id,method,args});});});
    return page;
  }
  async function until(fn){for(let i=0;i<100;i++){const data=await call('snapshot');if(fn(data))return data;await wait(50);}throw new Error('Native persistence condition timed out');}
  async function close(){if(!page||page.isClosed()){if(native&&native.exitCode===null)native.kill();return;}await call('test.close');for(let i=0;i<100&&native.exitCode===null;i++)await wait(100);assert.equal(native.exitCode,0,'Save flush must finish before closing');await browser.close();page=null;await wait(1000);}
  function check(name){checks.push(name);process.stdout.write(`PASS ${name}\n`);}
  async function screenshot(name){await page.evaluate(()=>{document.querySelector('.content-scroll')?.scrollTo(0,0);document.querySelector('.detail-body')?.scrollTo(0,0);});await page.screenshot({path:path.join(run,`${name}.png`)});}
  async function report(error){await writeFile(path.join(run,'ui-report.json'),JSON.stringify({passed:!error,count:checks.length,checks,errors,error:error?.stack,run},null,2));process.stdout.write(`REPORT ${run}\n`);}
  return {boot,call,snapshot:()=>call('snapshot'),until,close,check,screenshot,report,errors,run,get page(){return page;}};
}
