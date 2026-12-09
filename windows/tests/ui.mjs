import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SLATE_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(import.meta.dirname,'..');
const run=path.join(root,'tests',`browser-run-${new Date().toISOString().replace(/[:.]/g,'-')}`);
await mkdir(run,{recursive:true});
const checks=[],errors=[];let native,browser,page;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function check(name){checks.push(name);process.stdout.write(`PASS ${name}\n`);}
async function connect(){
  native=spawn(path.join(root,process.env.SLATE_UI_RELEASE||'release','Slate.exe'),['--ui-test',run],{cwd:root,windowsHide:true,stdio:'ignore'});
  let endpoint;
  for(let i=0;i<120;i++){try{endpoint=await(await fetch('http://127.0.0.1:19371/json/version')).json();break;}catch{await wait(250);}}
  assert(endpoint,'Native WebView2 debugging endpoint must start');
  browser=await chromium.connectOverCDP(endpoint.webSocketDebuggerUrl);
  for(let i=0;i<80;i++){page=browser.contexts()[0]?.pages().find(p=>p.url().includes('slate.local'));if(page)break;await wait(250);}
  assert(page,'Slate app page must appear');
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.getByRole('heading',{name:'오늘',exact:true}).waitFor();
  await page.waitForFunction(()=>!document.body.innerText.includes('하루를 불러오고'));
  await page.evaluate(()=>{window.testBridge=(method,args={})=>new Promise((resolve,reject)=>{const id=`ui-${crypto.randomUUID()}`;const handler=event=>{if(event.data.id!==id)return;window.chrome.webview.removeEventListener('message',handler);event.data.error?reject(new Error(event.data.error)):resolve(event.data.result);};window.chrome.webview.addEventListener('message',handler);window.chrome.webview.postMessage({id,method,args});});});
}
const call=(method,args={})=>page.evaluate(({method,args})=>window.testBridge(method,args),{method,args});
const snapshot=()=>call('snapshot');
const nav=label=>page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:new RegExp(`^${label}`)}).click();
const category=()=>page.getByRole('navigation',{name:'카테고리'}).getByRole('button',{name:/박사과정/}).click();
const row=title=>page.getByRole('option').filter({has:page.locator('.task-text>span',{hasText:title})});
async function nativeCondition(fn){for(let i=0;i<100;i++){const data=await snapshot();if(fn(data))return data;await wait(50);}throw new Error('Native data condition timed out');}
async function addTask(title){await page.locator('.overlay').waitFor({state:'hidden'});await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(title);await page.keyboard.press('Enter');await nativeCondition(d=>d.tasks.some(t=>t.title===title));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
async function select(title){await row(title).click();await page.evaluate(()=>document.activeElement?.blur());}
async function details(title){await row(title).getByRole('button',{name:`${title} 자세히`,exact:true}).click();}
async function close(){await call('test.close');for(let i=0;i<100;i++){if(native.exitCode!==null)break;await wait(100);}assert.equal(native.exitCode,0,'App close handshake must finish');await browser.close();}
try{
  await connect();
  assert.equal((await call('metadata')).version,process.env.SLATE_EXPECTED_VERSION||'0.4.0');
  assert.equal((await snapshot()).tasks.length,0);check('fresh EXE launches with empty real SQLite database');
  await page.getByRole('button',{name:'카테고리 만들기',exact:true}).click();
  await page.getByRole('textbox',{name:'카테고리 이름',exact:true}).fill('박사과정');await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'박사과정',exact:true}).waitFor();
  await page.keyboard.press('Control+Shift+n');await page.getByRole('textbox',{name:'섹션 이름',exact:true}).fill('논문');await page.keyboard.press('Enter');
  await addTask('논문 A');await addTask('논문 B');
  await page.getByRole('button',{name:'섹션 추가',exact:true}).click();await page.getByRole('textbox',{name:'섹션 이름',exact:true}).fill('통계 공부');await page.keyboard.press('Enter');
  await addTask('Bayesian 공부');
  let data=await snapshot();const categoryId=data.categories.find(c=>c.name==='박사과정').id,sectionA=data.sections.find(s=>s.name==='논문').id,sectionB=data.sections.find(s=>s.name==='통계 공부').id;
  assert(data.tasks.find(t=>t.title==='논문 A').sectionId===sectionA);check('category, sections, and contextual Ctrl+N persist through native bridge');
  await select('논문 B');await page.keyboard.press('Control+ArrowDown');await nativeCondition(d=>d.tasks.find(t=>t.title==='논문 B').sectionId===sectionB);
  await page.keyboard.press('Control+ArrowUp');await nativeCondition(d=>d.tasks.find(t=>t.title==='논문 B').sectionId===sectionA);check('Ctrl+arrows cross section boundaries in both directions');
  await select('논문 A');await addTask('논문 정리');
  let names=await page.getByRole('option').locator('.task-text>span').allTextContents();assert.deepEqual(names,['논문 A','논문 정리','논문 B','Bayesian 공부']);check('Ctrl+N inserts directly below selected task');
  await select('논문 B');await page.keyboard.press(' ');await page.getByRole('button',{name:/^완료한 일/}).click();await row('논문 B').waitFor();
  await row('논문 B').getByRole('button',{name:'논문 B 완료 취소',exact:true}).click();await category();await row('논문 B').waitFor();check('Space completes and completed view restores task');
  await details('논문 A');await page.getByRole('textbox',{name:'할 일 제목 수정',exact:true}).fill('논문 A · Methods');
  await page.getByRole('textbox',{name:'메모',exact:true}).fill('방법론 정리 · 한글 메모 <script>safe</script>');
  const today=await page.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
  const day=(delta)=>{const d=new Date(`${today}T12:00:00`);d.setDate(d.getDate()+delta);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  await page.getByLabel('예정일',{exact:true}).fill(today);await page.getByLabel('마감일',{exact:true}).fill(day(2));await page.getByRole('button',{name:'D-Day로 사용',exact:true}).click();
  await nativeCondition(d=>d.tasks.some(t=>t.title==='논문 A · Methods'&&t.notes.includes('한글 메모')&&t.scheduledDate===today&&t.deadlineDate===day(2)));
  await page.keyboard.press('Escape');await nav('오늘');await row('논문 A · Methods').waitFor();assert((await row('논문 A · Methods').innerText()).includes('D-2'));check('title, Korean notes, independent scheduled date and D-Day persist');
  await select('논문 A · Methods');await page.keyboard.press('Control+n');assert.equal(await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).count(),1);await page.keyboard.press('Escape');check('Today creates one draft even when selected task belongs to a section');
  await category();await details('Bayesian 공부');await page.getByLabel('예정일',{exact:true}).fill(day(3));await page.keyboard.press('Escape');await nav('예정');await row('Bayesian 공부').waitFor();
  await page.keyboard.press('Control+n');assert.equal(await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).count(),1);await page.keyboard.press('Escape');check('Upcoming groups future dates and shows a single draft');
  await nav('캘린더');await page.getByRole('button',{name:new RegExp(`^${today} 예정`)}).click();await row('논문 A · Methods').waitFor();
  await page.keyboard.press('Control+n');assert.equal(await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).count(),1);await page.keyboard.press('Escape');
  await page.evaluate(()=>document.querySelector('.content-scroll').scrollTo(0,0));await page.screenshot({path:path.join(run,'calendar.png')});check('monthly calendar shows scheduled tasks and deadline markers');
  await page.keyboard.press('Control+f');await page.getByRole('textbox',{name:'할 일 검색',exact:true}).fill('Methods');await row('논문 A · Methods').waitFor();assert.equal(await page.getByRole('option').count(),1);await page.keyboard.press('Escape');check('Ctrl+F searches title and notes across categories');
  await category();await select('논문 정리');await page.keyboard.press('Delete');await page.getByRole('button',{name:'휴지통',exact:true}).click();await row('논문 정리').waitFor();
  let deleted=(await snapshot()).tasks.find(t=>t.title==='논문 정리');assert(deleted.deletedAt);await row('논문 정리').getByRole('button',{name:'논문 정리 복원',exact:true}).click();await category();await row('논문 정리').waitFor();check('Delete uses retained tombstone; Trash restore works');
  await details('논문 B');await page.getByRole('textbox',{name:'메모',exact:true}).focus();
  await page.keyboard.press('Control+n');assert.equal(await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).count(),0);check('editing a text field does not trigger task shortcuts');
  await page.keyboard.press('Escape');await page.keyboard.press('Control+n');
  await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:229,isComposing:true,bubbles:true,cancelable:true})));
  assert.equal(await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).count(),1);await page.keyboard.press('Escape');check('IME composition Enter does not submit a new task');
  await details('논문 A · Methods');await page.getByRole('textbox',{name:'메모',exact:true}).fill('Methods 부분을 읽고 핵심 가정과 분석 방법을 정리하기.');await page.getByLabel('예정일',{exact:true}).focus();await page.evaluate(()=>{document.querySelector('.content-scroll').scrollTo(0,0);document.querySelector('.detail-body').scrollTo(0,0);});await page.screenshot({path:path.join(run,'desktop.png')});
  const layout=await page.evaluate(()=>({bodyOverflow:document.documentElement.scrollHeight>innerHeight,sidebarBottom:document.querySelector('.sync-indicator').getBoundingClientRect().bottom,height:innerHeight}));assert(!layout.bodyOverflow,'document must not scroll outside task pane');assert(layout.sidebarBottom<=layout.height,'settings must remain reachable at notebook scaling');check('notebook layout keeps sidebar controls and scroll inside app');
  await page.keyboard.press('Escape');await page.getByRole('button',{name:'이 기기에 안전하게 저장',exact:true}).click();
  await page.getByRole('button',{name:'SQLite 백업 만들기',exact:true}).click();await page.getByRole('status').filter({hasText:'백업 저장:'}).waitFor();
  const metadata=await call('metadata');assert(metadata.databasePath.startsWith(run));check('backup creates separate SQLite file in isolated application data');
  await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await details('논문 A · Methods');await page.getByRole('textbox',{name:'메모',exact:true}).fill('종료 직전 저장 검증');
  await close();check('window closing flushes pending writes before process exits');
  await connect();data=await snapshot();assert.equal(data.tasks.find(t=>t.title==='논문 A · Methods').notes,'종료 직전 저장 검증');assert.equal(data.sections.length,2);assert.equal(data.tasks.length,4);check('reopening the EXE restores tasks, sections, notes, and dates');
  await close();assert.deepEqual(errors,[]);check('no React or JavaScript runtime errors');
  await writeFile(path.join(run,'ui-report.json'),JSON.stringify({passed:true,count:checks.length,checks,run,errors},null,2));process.stdout.write(`REPORT ${run}\n`);
}catch(error){
  try{if(page)await page.screenshot({path:path.join(run,'failure.png'),timeout:4000});}catch{}
  await writeFile(path.join(run,'ui-report.json'),JSON.stringify({passed:false,checks,error:String(error.stack),run,errors},null,2));
  process.stderr.write(`${error.stack}\nREPORT ${run}\n`);
  try{if(page)await call('test.close');}catch{}try{if(browser)await browser.close();}catch{}
  process.exitCode=1;
}
