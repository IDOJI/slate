// Synthetic account and SQLite bridge only; all external networking is blocked.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLATE_PLAYWRIGHT_MODULE||'/Users/mac/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(import.meta.dirname,'../../windows/dist');
const server=createServer(async(req,res)=>{try{const name=new URL(req.url,'http://localhost').pathname;const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(root+path.sep))throw Error('invalid path');res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.SLATE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:1200,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',route=>route.abort());
 await page.addInitScript(()=>{
  const owner='11111111-1111-4111-8111-111111111111',stamp='2026-10-09T00:00:00.000Z';
  const row={id:'conflict-task',categoryId:'inbox',sectionId:null,title:'이 기기의 제목',notes:'<script>window.compromised=true</script>',sortKey:'m0',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:stamp,updatedAt:stamp};
  const remote={...row,title:'다른 기기의 제목',notes:'다른 기기 메모'},candidate={...remote,title:row.title};
  const conflict={entity:'tasks',entityId:row.id,ids:[1],local:row,remote,candidate,fields:['title']};
  const toServer=value=>Object.fromEntries(Object.entries(value).map(([k,v])=>[k.replace(/[A-Z]/g,c=>'_'+c.toLowerCase()),v]));
  window.fixture={calls:[],fail:false,pending:[{id:1,entity:'tasks',entityId:row.id,payload:row}],conflicts:[conflict],snapshot:{categories:[{id:'inbox',name:'수집함',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null}],sections:[],tasks:[row]},cache:{cursor:'0'},settings:{'sync.config':JSON.stringify({url:'https://fixture.supabase.co',publishableKey:'sb_publishable_fixture'}),'sync.binding':JSON.stringify({url:'https://fixture.supabase.co',userId:owner}),'sync.installation':JSON.stringify('fixture'),'sync.session':JSON.stringify({user:{id:owner,email:'fixture@example.test'},access_token:'fixture-access',refresh_token:'fixture-refresh',expires_at:9999999999})}};
  window.fetch=async(url,init)=>{if(String(url).endsWith('slate_schema_version'))return new Response('4');if(String(url).endsWith('slate_apply_change_v4'))return new Response(JSON.stringify({conflict:true,fields:['title'],row:{...toServer(remote),owner_id:owner},candidate:{...toServer(candidate),owner_id:owner}}));if(String(url).endsWith('slate_pull_changes'))return new Response(JSON.stringify({cursor:'1',has_more:false,changes:[]}));throw Error('Unexpected network');};
  window.webkit={messageHandlers:{slate:{postMessage:async({id,method,args={}})=>{const f=window.fixture;f.calls.push({method,args});try{let result;
   if(method==='settings.get')result=f.settings[args.key]??null;
   else if(method==='settings.set'){f.settings[args.key]=args.value;result=true;}
   else if(method==='snapshot'||method==='mutation'||method==='sync.merge')result=f.snapshot;
   else if(method==='sync.pending')result=f.pending;
   else if(method==='metadata')result={version:'sync-v4-test',syncProtocol:4,pendingCount:f.pending.length,dataDirectory:'Synthetic test only'};
   else if(method==='sync.cache.get')result=args.key==='conflicts'?JSON.stringify(f.conflicts):f.cache[args.key]??null;
   else if(method==='sync.cache.set'){if(args.key==='conflicts')f.conflicts=JSON.parse(args.value);else f.cache[args.key]=args.value;result=true;}
   else if(method==='sync.resolve'){if(f.fail)throw Error('그동안 항목이 변경되었습니다. 다시 동기화한 뒤 선택하세요.');f.snapshot.tasks[0]=args.choice==='local'?args.candidate:args.remote;f.pending=[];result=true;}
   else if(method==='google.status')result={configured:false,connected:false,connecting:false,mode:'ical',oauth:{configured:false,connected:false}};
   else if(method==='google.calendars'||method==='google.events')result={items:[]};else result=true;return {id,result};
  }catch(e){return {id,error:e.message};}}}}};
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.locator('.sidebar-settings').click();await page.getByRole('tab',{name:'동기화',exact:true}).click();
 const panel=page.getByRole('region',{name:'기기 간 수정 충돌'});await panel.waitFor();await panel.locator('summary').click();
 assert.match(await panel.innerText(),/이 기기의 제목/);const values=await panel.locator('textarea').evaluateAll(items=>items.map(x=>x.value));assert.ok(values.includes('이 기기의 제목'));assert.ok(values.includes('다른 기기의 제목'));assert.equal(await page.evaluate(()=>window.compromised),undefined);
 await page.evaluate(()=>window.fixture.fail=true);await panel.getByRole('button',{name:'다른 기기 변경 사용',exact:true}).click();await panel.getByRole('alert').waitFor();assert.equal(await page.evaluate(()=>window.fixture.pending.length),1);
 await page.evaluate(()=>window.fixture.fail=false);await panel.getByRole('button',{name:'내 변경 적용',exact:true}).click();await panel.waitFor({state:'hidden'});
 const chosen=await page.evaluate(()=>window.fixture.snapshot.tasks[0]);assert.equal(chosen.title,'이 기기의 제목');assert.equal(chosen.notes,'다른 기기 메모');
 assert.deepEqual(errors,[]);process.stdout.write('PASS conflict preview, stale-edit rejection, choice, preserved remote memo, safe text rendering and refreshed snapshot\n');
}finally{await browser?.close();server.close();}
