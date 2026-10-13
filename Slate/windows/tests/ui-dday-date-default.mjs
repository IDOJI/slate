import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.80';
const h=await nativeHarness('dday-date-default');
try{
 let p=await h.boot();const days=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};return {today:key(0),future:key(9),past:key(-3),explicit:key(20)};});
 const stamp=new Date().toISOString(),base={categoryId:'inbox',sectionId:null,notes:'Preserved notes',scheduledStartMinute:null,scheduledEndMinute:null,completedAt:null,deletedAt:null,ddayEnabled:false,deadlineDate:null,createdAt:stamp,updatedAt:stamp};
 const seeds=[{...base,id:'keyboard-date',title:'단축키 날짜 검증',sortKey:'001',scheduledDate:days.future},{...base,id:'flag-date',title:'깃발 날짜 검증',sortKey:'002',scheduledDate:days.past},{...base,id:'explicit-date',title:'기존 마감일 검증',sortKey:'003',scheduledDate:days.future,deadlineDate:days.explicit}];
 await h.call('mutation',{changes:seeds.map(value=>({entity:'tasks',value}))});await h.close();p=await h.boot();
 await p.emulateMedia({reducedMotion:'reduce'});const nav=p.getByRole('navigation',{name:'주요 화면'});
 await nav.getByRole('button',{name:/^Time Table/}).click();await p.getByLabel('시간표 날짜',{exact:true}).fill(days.future);
 await p.getByRole('button',{name:'09:00에 새 할 일',exact:true}).click();const input=p.getByRole('dialog',{name:'시간 블록 만들기'}).getByRole('combobox',{name:'새 할 일 제목'});
 await input.fill('특정 날짜 D-Day 검증');await input.press('Enter');const created=(await h.until(d=>d.tasks.some(t=>t.title==='특정 날짜 D-Day 검증'))).tasks.find(t=>t.title==='특정 날짜 D-Day 검증');
 assert.equal(created.scheduledDate,days.future);assert.equal(created.deadlineDate,null);
 await p.locator('.timetable-block').filter({hasText:created.title}).dblclick();await p.getByRole('button',{name:'D-Day로 사용',exact:true}).click();
 const enabled=(await h.until(d=>d.tasks.find(t=>t.id===created.id).ddayEnabled)).tasks.find(t=>t.id===created.id);
 assert.equal(enabled.deadlineDate,days.future);assert.equal(enabled.scheduledStartMinute,540);assert.equal(enabled.scheduledEndMinute,570);assert.equal(await p.getByLabel('마감일',{exact:true}).inputValue(),days.future);
 h.check('Creating a task on another timetable date and enabling D-Day uses that date, retaining its 30-minute placement');
 await p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();await nav.getByRole('button',{name:/^수집함/}).click();
 await p.locator('[data-task-id="keyboard-date"]').click();await p.keyboard.press('Control+d');assert.equal((await h.until(d=>d.tasks.find(t=>t.id==='keyboard-date').ddayEnabled)).tasks.find(t=>t.id==='keyboard-date').deadlineDate,days.future);
 await p.getByRole('button',{name:'깃발 날짜 검증 D-Day 등록',exact:true}).click();assert.equal((await h.until(d=>d.tasks.find(t=>t.id==='flag-date').ddayEnabled)).tasks.find(t=>t.id==='flag-date').deadlineDate,days.past);
 await p.getByRole('button',{name:'기존 마감일 검증 D-Day 등록',exact:true}).click();assert.equal((await h.until(d=>d.tasks.find(t=>t.id==='explicit-date').ddayEnabled)).tasks.find(t=>t.id==='explicit-date').deadlineDate,days.explicit);
 h.check('Ctrl+D and flag use scheduled dates; an explicit deadline is preserved');
 await h.close();p=await h.boot();const saved=await h.snapshot();assert.equal(saved.tasks.find(t=>t.id===created.id).deadlineDate,days.future);assert.equal(saved.tasks.find(t=>t.id==='flag-date').deadlineDate,days.past);assert.equal(saved.tasks.find(t=>t.id==='explicit-date').deadlineDate,days.explicit);assert.deepEqual(h.errors,[]);
 h.check('D-Day dates persist through the native database and app restart');await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
