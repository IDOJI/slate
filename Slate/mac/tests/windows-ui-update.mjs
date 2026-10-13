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
    const colors=Array.from({length:13},(_,i)=>({id:'color-'+String(i).padStart(2,'0'),name:'카테고리 '+i,sortKey:String(i),createdAt:stamp,updatedAt:stamp,deletedAt:null}));
    const f=window.fixture;f.snapshot.categories.push(...colors);
    f.snapshot.sections=[{id:'section-a',categoryId:colors[0].id,name:'섹션 A',sortKey:'a',createdAt:stamp,updatedAt:stamp,deletedAt:null},{id:'section-b',categoryId:colors[0].id,name:'섹션 B',sortKey:'b',createdAt:stamp,updatedAt:stamp,deletedAt:null}];
    f.snapshot.tasks=[{...task,id:'placed-a',categoryId:colors[0].id,sectionId:'section-a',sortKey:'a',title:'위쪽 시간 조절 검증',scheduledStartMinute:540,scheduledEndMinute:600},{...task,id:'placed-b',categoryId:colors[0].id,sectionId:'section-b',sortKey:'b',title:'같은 카테고리 다른 섹션',scheduledStartMinute:510,scheduledEndMinute:540},{...task,id:'unplaced',categoryId:colors[0].id,sortKey:'c',title:'같은 카테고리 미배치',scheduledStartMinute:null,scheduledEndMinute:null},...colors.slice(1).map((c,i)=>({...task,id:'color-task-'+(i+1),categoryId:c.id,sortKey:String(i),title:'색상 검증 '+(i+1),scheduledStartMinute:630+i*30,scheduledEndMinute:660+i*30}))];
    const shifted=n=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
    f.future=shifted(7);f.past=shifted(-3);f.explicit=shifted(20);
    for(const [id,title,planned,deadline] of [['future','예정일 D-Day 검증',f.future,null],['keyboard','단축키 D-Day 검증',f.future,null],['past','과거 예정일 검증',f.past,null],['deadline','명시 마감일 검증',f.future,f.explicit]])f.snapshot.tasks.push({...task,id,title,sortKey:id,scheduledDate:planned,deadlineDate:deadline,scheduledStartMinute:540,scheduledEndMinute:600});
    window.webkit={messageHandlers:{slate:{postMessage:async({id,method,args={}})=>{
      const f=window.fixture;f.calls.push({method,args});let result;
      if(method==='settings.get')result=f.settings[args.key]??null;
      else if(method==='settings.set'){f.settings[args.key]=args.value;result=true;}
      else if(method==='mutation'){if(f.failWrite)return {id,error:'Synthetic write failure'};for(const change of args.changes??[]){const rows=f.snapshot[change.entity],index=rows?.findIndex(row=>row.id===change.value.id);if(index>=0)rows[index]=change.value;else rows?.push(change.value);}result=structuredClone(f.snapshot);}
      else if(method==='snapshot'||method==='sync.merge')result=structuredClone(f.snapshot);
      else if(method==='sync.pending')result=[];
      else if(method==='metadata')result={version:'test',pendingCount:0,dataDirectory:'Synthetic fixture'};
      else if(method==='google.status')result={configured:true,connected:true,connecting:false,lastError:'',mode:'oauth',canCreate:true,oauth:{configured:true,connected:true,connecting:false,lastError:''}};
      else if(method==='google.calendars')result={items:[{id:'fixture-calendar',summary:'테스트 캘린더',primary:true,accessRole:f.reader?'reader':'owner'}]};
      else if(method==='google.events')result={items:structuredClone(f.events)};
      else if(method==='google.update'){const e=f.events.find(event=>event.id===args.eventId);if(args.changes.start)e.start={dateTime:args.changes.start};if(args.changes.end)e.end={dateTime:args.changes.end};e.etag+='x';result=structuredClone(e);}
      else result=true;return {id,result};
    }}}};
  });

  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.locator('.sidebar').waitFor();
  const nav=()=>page.getByRole('navigation',{name:'주요 화면'});
  const enter=async()=>{await nav().getByRole('button',{name:/^Time Table/}).click();await page.locator('.google-block').waitFor();await page.locator('.timetable-scroll').evaluate(e=>e.scrollTop=7*60*1.4);};
  const saved=id=>page.evaluate(id=>window.fixture.snapshot.tasks.find(t=>t.id===id),id);
  await enter();
  const initial=await page.evaluate(()=>structuredClone(window.fixture.snapshot));
  const colors=await page.locator('.timetable-block:not(.google-block)').evaluateAll(es=>es.map(e=>({title:e.querySelector('strong').textContent,edge:getComputedStyle(e).borderLeftColor,bg:getComputedStyle(e).backgroundColor,category:e.querySelector('.timetable-block-category').textContent})));
  assert.equal(new Set(colors.filter(v=>v.title==='위쪽 시간 조절 검증'||v.title.startsWith('색상 검증 ')).map(v=>v.edge)).size,13);
  const first=colors.find(v=>v.title==='위쪽 시간 조절 검증'),same=colors.find(v=>v.title==='같은 카테고리 다른 섹션');assert.equal(first.edge,same.edge);assert.equal(first.bg,same.bg);assert.equal(first.category.trim(),'· 카테고리 0');
  assert.equal(await page.locator('.timetable-task-chip').filter({hasText:'같은 카테고리 미배치'}).evaluate(e=>getComputedStyle(e).borderLeftColor),first.edge);
  check('Thirteen category colors are distinct; same-category sections and planning cards match, with category labels');
  await page.getByRole('button',{name:'테마 설정',exact:true}).click();await page.getByRole('button',{name:'테마 색상 사용',exact:true}).click();
  const names=await page.locator('.theme-option').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')??e.innerText));
  for(const name of names){
    await page.getByRole('button',{name,exact:true}).click();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const contrast=await page.locator('.timetable-block:not(.google-block)').evaluateAll(es=>{
      const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>s.startsWith('color(srgb')?n*255:n);
      const lum=s=>rgb(s).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
      const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      return es.map(e=>{const s=getComputedStyle(e),bg=lum(s.backgroundColor),sample=document.createElement('div');sample.style.backgroundColor=s.getPropertyValue('--task-group-bg');document.body.append(sample);const expected=rgb(getComputedStyle(sample).backgroundColor),correct=rgb(s.backgroundColor).every((n,i)=>Math.abs(n-expected[i])<1);sample.remove();return {correct,ink:ratio(lum(s.color),bg),edge:ratio(lum(s.borderLeftColor),bg)};});
    });
    for(const c of contrast){assert(c.correct,name+' category fill');assert(c.ink>=4.5,name+' readable text');assert(c.edge>=3,name+' stripe contrast');}
  }
  check('Every myth theme retains category fills and accessible text/stripe contrast');
  await page.getByRole('button',{name:'Artemis 테마',exact:true}).click();await page.getByRole('button',{name:'설정 닫기',exact:true}).click();
  await page.screenshot({path:path.join(import.meta.dirname,'windows-ui-dark.png')});
  await page.getByRole('button',{name:'테마 설정',exact:true}).click();await page.getByRole('button',{name:'Apollo 테마',exact:true}).click();await page.getByRole('button',{name:'설정 닫기',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.fixture.snapshot),initial);check('Changing themes never writes or changes task/category/time data');
  const block=page.locator('.timetable-block').filter({hasText:'위쪽 시간 조절 검증'}),top=block.getByRole('button',{name:'위쪽 시간 조절 검증 시작 시간 조절',exact:true}),bottom=block.getByRole('button',{name:'위쪽 시간 조절 검증 종료 시간 조절',exact:true});
  const drag=async(handle,delta)=>{const b=await handle.boundingBox();assert(b);await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2+delta*1.4,{steps:8});await page.mouse.up();};
  await drag(top,-30);await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='placed-a').scheduledStartMinute===510);assert.equal((await saved('placed-a')).scheduledEndMinute,600);assert.equal((await saved('placed-a')).notes,'Preserved notes');check('Dragging the top expands upward without moving the end or losing notes, including overlap reflow');
  await drag(top,75);await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='placed-a').scheduledStartMinute===585);await drag(top,60);assert.equal((await saved('placed-a')).scheduledStartMinute,585);check('Top shrinking stops at 15 minutes without crossing the end');
  await drag(bottom,30);await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='placed-a').scheduledEndMinute===630);assert.equal((await saved('placed-a')).scheduledStartMinute,585);
  await top.focus();await page.keyboard.press('ArrowUp');await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='placed-a').scheduledStartMinute===570);check('Bottom resize preserves the start; keyboard top adjustment uses 15-minute steps');
  const beforeCancel=await page.evaluate(()=>window.fixture.calls.filter(c=>c.method==='mutation').length);
  const b=await top.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y-42,{steps:6});await page.keyboard.press('Escape');await page.mouse.up();assert.equal((await saved('placed-a')).scheduledStartMinute,570);assert.equal(await page.evaluate(()=>window.fixture.calls.filter(c=>c.method==='mutation').length),beforeCancel);check('Escape cancels a top resize without a task write');
  await page.waitForTimeout(400);const box=await block.boundingBox();await page.mouse.move(box.x+15,box.y+20);await page.mouse.down();await page.mouse.move(box.x+15,box.y+20+42,{steps:8});await page.mouse.up();await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='placed-a').scheduledStartMinute===600);assert.equal((await saved('placed-a')).scheduledEndMinute,660);check('Dragging the body still moves the complete time block');
  await page.waitForTimeout(400);const gt=page.locator('.google-block').getByRole('button',{name:'테스트 Google 일정 Google 시작 시간 조절',exact:true});await gt.focus();await page.keyboard.press('ArrowUp');await page.waitForFunction(()=>window.fixture.calls.some(c=>c.method==='google.update'));const event=await page.evaluate(()=>window.fixture.events[0]);assert.equal(new Date(event.start.dateTime).getMinutes(),45);assert.equal(new Date(event.end.dateTime).getHours(),10);
  await page.evaluate(()=>window.fixture.reader=true);await page.locator('.google-calendar-toolbar').getByRole('button',{name:'새로고침',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.google-block .timetable-resize').length===0);check('Editable Google events have a top handle; read-only events have no resize handles');
  await page.screenshot({path:path.join(import.meta.dirname,'windows-ui-light.png')});
  await nav().getByRole('button',{name:/^수집함/}).click();
  await page.getByRole('button',{name:'예정일 D-Day 검증 자세히',exact:true}).click();await page.getByRole('button',{name:'D-Day로 사용',exact:true}).click();
  await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='future').ddayEnabled);assert.equal((await saved('future')).deadlineDate,await page.evaluate(()=>window.fixture.future));assert.equal((await saved('future')).scheduledStartMinute,540);assert.equal((await saved('future')).scheduledEndMinute,600);check('Detail D-Day registration uses the scheduled day and preserves the time');
  await page.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();
  await page.locator('[data-task-id="keyboard"]').click();await page.keyboard.press('Meta+d');await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='keyboard').ddayEnabled);assert.equal((await saved('keyboard')).deadlineDate,await page.evaluate(()=>window.fixture.future));check('Command+D uses the scheduled date');
  await page.getByRole('button',{name:'과거 예정일 검증 D-Day 등록',exact:true}).click();await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='past').ddayEnabled);assert.equal((await saved('past')).deadlineDate,await page.evaluate(()=>window.fixture.past));
  await page.getByRole('button',{name:'명시 마감일 검증 D-Day 등록',exact:true}).click();await page.waitForFunction(()=>window.fixture.snapshot.tasks.find(t=>t.id==='deadline').ddayEnabled);assert.equal((await saved('deadline')).deadlineDate,await page.evaluate(()=>window.fixture.explicit));check('Flag registration respects past planned dates and keeps explicit deadlines');
  assert.equal((await saved('future')).notes,'Preserved notes');assert.deepEqual(errors,[]);
  process.stdout.write(checks.length+' Windows-to-Mac UI checks passed\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}

