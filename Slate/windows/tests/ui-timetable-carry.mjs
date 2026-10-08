import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.40';
const h=await nativeHarness('timetable-carry');
try{
 let p=await h.boot();
 const {today,yesterday,older,tomorrow}=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};return {today:key(0),yesterday:key(-1),older:key(-2),tomorrow:key(1)};});
 const base={categoryId:'inbox',sectionId:null,notes:'preserve notes',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),deletedAt:null,completedAt:null,scheduledDate:yesterday,deadlineDate:tomorrow,ddayEnabled:false,scheduledStartMinute:480,scheduledEndMinute:555,sortKey:'001'};
 const tasks=[{...base,id:'carry',title:'재배치할 연구'},{...base,id:'older',title:'이틀 전 연구',scheduledDate:older,scheduledEndMinute:510},{...base,id:'never',title:'배치 안 한 일',scheduledStartMinute:null,scheduledEndMinute:null},{...base,id:'done',title:'완료한 연구',completedAt:base.createdAt},{...base,id:'deleted',title:'삭제한 연구',deletedAt:base.createdAt},{...base,id:'today',title:'오늘 배치',scheduledDate:today},{...base,id:'future',title:'내일 배치',scheduledDate:tomorrow}];
 await h.call('mutation',{changes:tasks.map(value=>({entity:'tasks',value}))});await h.close();p=await h.boot();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();
 await p.getByLabel('시간표 날짜',{exact:true}).fill(tomorrow);
 await p.getByRole('button',{name:'이전 미완료',exact:true}).click();
 await p.waitForFunction(day=>document.querySelector('.timetable-date-controls input').value===day,today);
 const chips=p.locator('.timetable-task-chip');assert.equal(await chips.count(),2);assert.deepEqual(await chips.locator('strong').allTextContents(),['이틀 전 연구','재배치할 연구']);
 assert.match(await chips.last().getAttribute('title'),new RegExp(yesterday+' · 08:00–09:15'));
 h.check('Previous incomplete switches to today and excludes completed, deleted, never placed, today and future tasks');
 const before=(await h.snapshot()).tasks.find(t=>t.id==='carry');
 await chips.filter({hasText:'재배치할 연구'}).dragTo(p.getByRole('button',{name:'10:00에 새 할 일',exact:true}),{sourcePosition:{x:25,y:20},targetPosition:{x:20,y:2}});
 const saved=await h.until(d=>d.tasks.find(t=>t.id==='carry').scheduledDate===today);
 const moved=saved.tasks.find(t=>t.id==='carry');assert.equal(moved.scheduledStartMinute,600);assert.equal(moved.scheduledEndMinute,675);assert.equal(saved.tasks.length,tasks.length);
 for(const field of ['id','title','notes','categoryId','sectionId','deadlineDate','completedAt','deletedAt','sortKey'])assert.deepEqual(moved[field],before[field]);
 assert.equal(await chips.count(),1);assert.equal(await p.locator('.timetable-block').filter({hasText:'재배치할 연구'}).count(),1);
 h.check('Dragging carries the same task into today, preserves 75-minute duration and metadata, and removes it from the old-task tab');
 await h.screenshot('carried-into-today');await h.close();p=await h.boot();assert.deepEqual(await h.snapshot(),saved);assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');await h.close();}catch{}await h.report(error);throw error;}
