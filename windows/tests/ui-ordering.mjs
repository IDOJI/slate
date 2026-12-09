import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.2.1';
const h=await nativeHarness('ordering');let page;
const names=()=>page.locator('.task-row .task-text>span').allTextContents();
const nav=label=>page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:new RegExp(`^${label}`)}).click();
async function select(title){await page.locator('.task-row .task-text>span').filter({hasText:new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}$`)}).click();await page.evaluate(()=>document.activeElement?.blur());}
async function move(title,direction){await select(title);const before=await h.snapshot();await page.keyboard.press(`Control+Arrow${direction}`);return h.until(d=>JSON.stringify(d.tasks)!==JSON.stringify(before.tasks));}
async function boundary(title,direction){await select(title);const before=await h.snapshot();await page.keyboard.press(`Control+Arrow${direction}`);await page.waitForTimeout(150);assert.deepEqual(await h.snapshot(),before);}
const strip=tasks=>tasks.map(({sortKey,updatedAt,...task})=>task).sort((a,b)=>a.id.localeCompare(b.id));
try{
  page=await h.boot();assert.equal((await h.call('metadata')).version,process.env.SLATE_EXPECTED_VERSION||'0.4.0');
  await nav('수집함');
  for(const title of ['분류 없는 첫 할 일','분류 없는 둘째 할 일']){await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(title);await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===title));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
  await move('분류 없는 첫 할 일','Down');assert.deepEqual(await names(),['분류 없는 둘째 할 일','분류 없는 첫 할 일']);h.check('Ctrl arrows reorder uncategorized Inbox tasks without creating a category');
  const day=await page.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
  const plus=n=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const now=new Date().toISOString(),base=(id,n)=>({id,sortKey:String(n).padStart(30,'0'),createdAt:now,updatedAt:now,deletedAt:null});
  const task=(id,title,n,patch={})=>({...base(id,n),title,notes:'보존할 메모',categoryId:'inbox',sectionId:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,...patch});
  const fixtures=[
    task('today-a','오늘 A',100,{scheduledDate:day}),task('today-b','오늘 B',100,{scheduledDate:day,categoryId:'study',sectionId:'chapter'}),task('today-c','오늘 C',100,{scheduledDate:day}),
    task('past-older','더 이른 미뤄진 일',900,{scheduledDate:plus(-2)}),task('past-a','미뤄진 A',100,{scheduledDate:plus(-1)}),task('past-b','미뤄진 B',200,{scheduledDate:plus(-1),categoryId:'study',sectionId:'chapter'}),
    task('future-a','예정 A',100,{scheduledDate:plus(1)}),task('future-b','예정 B',200,{scheduledDate:plus(1),categoryId:'study',sectionId:'chapter'}),task('future-next','다음 날짜 예정',1,{scheduledDate:plus(2)}),
    task('dday-a','디데이 A',100,{deadlineDate:plus(3),ddayEnabled:true}),task('dday-b','디데이 B',200,{deadlineDate:plus(3),ddayEnabled:true,categoryId:'study',sectionId:'chapter'}),task('dday-next','디데이 다음날',1,{deadlineDate:plus(4),ddayEnabled:true}),
    task('deadline-a','마감 A',100,{deadlineDate:day}),task('deadline-b','마감 B',200,{deadlineDate:day,scheduledDate:plus(5),categoryId:'study'}),
    task('search-a','검색 A',1),task('search-b','검색 B',2,{categoryId:'study',sectionId:'chapter'}),task('search-c','검색 C',3),task('hidden','결과에 없는 항목',2,{categoryId:'study'}),
    task('done-a','완료 A',100,{completedAt:now}),task('done-b','완료 B',200,{completedAt:now,categoryId:'study'}),
  ];
  await h.call('mutation',{changes:[{entity:'categories',value:{...base('study',1),name:'공부'}},{entity:'sections',value:{...base('chapter',1),categoryId:'study',name:'챕터'}},...fixtures.map(value=>({entity:'tasks',value}))]});
  await h.close();page=await h.boot();await page.getByText('오늘 A',{exact:true}).waitFor();
  let before=await h.snapshot();await move('오늘 A','Down');assert.deepEqual((await names()).slice(-3),['오늘 B','오늘 A','오늘 C']);assert.deepEqual(strip((await h.snapshot()).tasks),strip(before.tasks));h.check('Today reorders across category and section boundaries, repairs tied keys and preserves task content');
  await boundary('오늘 B','Up');await boundary('오늘 C','Down');h.check('Today movement cannot cross to an earlier date or leave its date group');
  await move('미뤄진 A','Down');assert.deepEqual((await names()).slice(0,3),['더 이른 미뤄진 일','미뤄진 B','미뤄진 A']);await boundary('미뤄진 B','Up');assert.equal(await page.getByRole('heading',{name:/미뤄진 일 ·/}).count(),2);h.check('Overdue tasks are grouped chronologically and reorder only inside their exact scheduled date');
  await nav('예정');await move('예정 A','Down');assert.deepEqual((await names()).slice(0,2),['예정 B','예정 A']);await boundary('예정 A','Down');h.check('Upcoming reorders a shared date while preserving the next date boundary');
  await nav('D-Day');await move('디데이 A','Down');assert.deepEqual(await names(),['디데이 B','디데이 A','디데이 다음날']);await boundary('디데이 A','Down');h.check('D-Day movement stays within an identical deadline across categories');
  await nav('캘린더');await move('오늘 B','Down');assert.deepEqual((await names()).slice(0,3),['오늘 A','오늘 B','오늘 C']);await boundary('오늘 C','Down');h.check('Calendar planned tasks reorder inside the selected date without crossing to deadline-only rows');
  await move('마감 A','Down');assert.deepEqual((await names()).slice(-2),['마감 B','마감 A']);await boundary('마감 B','Up');h.check('Calendar deadline-only tasks reorder by the displayed deadline despite different scheduled dates');
  await page.keyboard.press('Control+f');await page.getByRole('textbox',{name:'할 일 검색',exact:true}).fill('검색 ');before=await h.snapshot();await move('검색 A','Down');assert.deepEqual(await names(),['검색 B','검색 A','검색 C']);assert.deepEqual((await h.snapshot()).tasks.find(t=>t.id==='hidden'),before.tasks.find(t=>t.id==='hidden'));assert.deepEqual(strip((await h.snapshot()).tasks),strip(before.tasks));h.check('Flat search reorders visible results and exhausted keys without changing hidden tasks or memberships');
  await nav('D-Day');await page.keyboard.press('Control+f');await page.getByRole('textbox',{name:'할 일 검색',exact:true}).fill('디데이');await move('디데이 A','Up');assert.deepEqual(await names(),['디데이 A','디데이 B','디데이 다음날']);await boundary('디데이 B','Down');h.check('D-Day search preserves deadline ordering and the same-day move limit');
  await page.getByRole('button',{name:/^완료한 일/}).click();await move('완료 A','Down');assert.deepEqual(await names(),['완료 B','완료 A']);assert((await h.snapshot()).tasks.filter(t=>t.id.startsWith('done-')).every(t=>t.completedAt===now));h.check('Completed list allows order changes without changing completion state');
  await nav('오늘');await page.getByRole('button',{name:'오늘 A 자세히',exact:true}).click();await page.getByRole('textbox',{name:'메모',exact:true}).focus();before=await h.snapshot();await page.keyboard.press('Control+ArrowUp');await page.waitForTimeout(150);assert.deepEqual(await h.snapshot(),before);await page.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();h.check('Ctrl arrows inside a text field remain text-editing keys');
  await h.screenshot('today-date-groups');const saved=await h.snapshot();await h.close();page=await h.boot();assert.deepEqual(await h.snapshot(),saved);assert.deepEqual((await names()).slice(0,3),['더 이른 미뤄진 일','미뤄진 B','미뤄진 A']);h.check('Actual EXE restart restores every reordered key and date group');
  await h.close();assert.deepEqual(h.errors,[]);h.check('No React or JavaScript runtime errors');await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);process.stderr.write(`${error.stack}\n`);try{await h.close();}catch{}process.exitCode=1;}
