// Isolated shared-UI regression harness. No real database, credentials or live service.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLATE_PLAYWRIGHT_MODULE||'/Users/mac/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const web=path.resolve(import.meta.dirname,'../../windows/dist');
export async function nativeHarness(label,fixtureMethods={}){
 const run=path.resolve(import.meta.dirname,'../../windows/tests','browser-mac-port-'+label+'-'+Date.now());await mkdir(run,{recursive:true});
 const stamp=new Date().toISOString(),snapshot={categories:[{id:'inbox',name:'수집함',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[]},settings=new Map();
 const errors=[],checks=[],mutationLog=[];let browser,context,page,state,closeReady=false,mutationFailure=null,mutationDelay=0,zoom=1;
 async function rpc(method,args={}){
  if(Object.hasOwn(fixtureMethods,method))return fixtureMethods[method](args);
  if(method==='snapshot')return structuredClone(snapshot);
  if(method==='sync.merge'){for(const change of args.changes??[]){const rows=snapshot[change.entity];assert(rows&&change.value?.id);const i=rows.findIndex(row=>row.id===change.value.id);if(i>=0)rows[i]=structuredClone(change.value);else rows.push(structuredClone(change.value));}return structuredClone(snapshot);}
  if(method==='mutation'){mutationLog.push(structuredClone(args.changes??[]));if(mutationDelay)await new Promise(resolve=>setTimeout(resolve,mutationDelay));if(mutationFailure){const message=mutationFailure;mutationFailure=null;throw Error(message);}for(const change of args.changes??[]){const rows=snapshot[change.entity];assert(rows&&change.value?.id);const i=rows.findIndex(row=>row.id===change.value.id);if(i>=0)rows[i]=structuredClone(change.value);else rows.push(structuredClone(change.value));}return structuredClone(snapshot);}
  if(method==='metadata')return {version:'0.6.160',pendingCount:0,dataDirectory:run};
  if(method==='settings.get')return settings.get(args.key)??null;
  if(method==='settings.set'){settings.set(args.key,args.value);return true;}
  if(method==='sync.pending')return [];
  if(method==='sync.ack')return {acknowledged:args.ids?.length??0};
  if(method==='app.closeReady'){closeReady=args.saved;return args.saved;}
  if(method==='shell.openUrl'){const raw=args.url;if(typeof raw!=='string'||!raw||raw.length>4096||raw.includes('\\')||/[\u0000-\u0020]/.test(raw))throw Error('HTTP 또는 HTTPS 웹 주소만 열 수 있습니다.');const u=new URL(raw);if(!['http:','https:'].includes(u.protocol)||!u.hostname||u.username||u.password)throw Error('HTTP 또는 HTTPS 웹 주소만 열 수 있습니다.');return {openedUrl:u.href};}
  if(method==='google.status')return {mode:'ical',connected:false,configured:false,connecting:false,lastError:'',oauth:{configured:false,connected:false,connecting:false,lastError:''}};
  if(method==='google.calendars'||method==='google.events')return {items:[]};
  if(method==='ui.zoom.get')return zoom;
  if(method==='ui.zoom.step'){zoom=args.step===0?1:Math.max(.5,Math.min(2,Math.round((zoom+args.step*.1)*10)/10));return zoom;}
  if(method==='activity.copy')return true;
  if(method==='activity.export')return {path:path.join(run,'synthetic-activity.txt')};
  if(method==='backup')return {path:path.join(run,'synthetic-backup.db')};
  throw Error('Unexpected isolated method '+method);
 }
 const server=createServer(async(req,res)=>{try{
  if(req.url==='/bridge'&&req.method==='POST'){let bytes='';for await(const chunk of req){bytes+=chunk;if(bytes.length>16*1024*1024)throw Error('Too large');}const {method,args}=JSON.parse(bytes);res.setHeader('Content-Type','application/json');try{res.end(JSON.stringify({result:await rpc(method,args)}));}catch(error){res.end(JSON.stringify({error:error.message}));}return;}
  const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(web,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(web+path.sep))throw Error('Invalid path');
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
  if(name==='/')res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' https:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
  res.end(await readFile(file));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 async function boot({host='mac'}={}){
  browser??=await chromium.launch({headless:true,executablePath:process.env.SLATE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  context=await browser.newContext({viewport:{width:1342,height:850},reducedMotion:'reduce',locale:'ko-KR',timezoneId:'Asia/Seoul',storageState:state});
  await context.route('https://**/*',route=>route.abort());
  await context.addInitScript(host=>{
   const request=async(method,args={})=>{const response=await fetch('/bridge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method,args})});const result=await response.json();if(result.error)throw Error(result.error);window.dispatchEvent(new MessageEvent('slate-test-response',{data:result}));return result.result;};
   window.__isolatedFixtureRPC=request;window.testBridge=request;
   if(host==='mac')window.webkit={messageHandlers:{slate:{postMessage:async({id,method,args})=>{try{return {id,result:await request(method,args)};}catch(error){return {id,error:error.message};}}}}};
   else window.__SLATE_TEST_BRIDGE__=request;
  },host);
  page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.locator('.sidebar').waitFor();return page;
 }
 async function close(){
  if(!context)return;
  if(page&&!page.isClosed()){closeReady=false;await page.evaluate(()=>window.dispatchEvent(new Event('slate-closing')));for(let i=0;i<100&&!closeReady;i++)await new Promise(r=>setTimeout(r,25));assert(closeReady,'Synthetic close must flush saved work');}
  state=await context.storageState();await context.close();context=null;page=null;
 }
 const call=(method,args={})=>page.evaluate(({method,args})=>window.testBridge(method,args),{method,args});
 async function until(fn){for(let i=0;i<200;i++){const value=await call('snapshot');if(fn(value))return value;await new Promise(r=>setTimeout(r,25));}throw Error('Synthetic persistence condition timed out');}
 const check=name=>{checks.push(name);process.stdout.write('PASS '+name+'\n');};
 const screenshot=async name=>{await page.screenshot({path:path.join(run,name+'.png')});};
 async function report(error){await writeFile(path.join(run,'ui-report.json'),JSON.stringify({kind:'isolated Mac bridge; not native Windows execution',passed:!error,checks,errors,error:error?.stack},null,2));process.stdout.write('REPORT '+run+'\n');await context?.close();context=null;await browser?.close();await new Promise(resolve=>server.close(resolve));}
 return {boot,close,call,until,check,screenshot,report,run,errors,mutationLog,failNextMutation(message='Synthetic mutation failure'){mutationFailure=message;},setMutationDelay(milliseconds){mutationDelay=milliseconds;},snapshot:()=>call('snapshot'),get page(){return page;}};
}
