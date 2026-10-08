import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.42';
const h=await nativeHarness('timetable-resize');
try{
 let p=await h.boot();const today=await p.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const base={categoryId:'inbox',sectionId:null,notes:'preserve notes',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),deletedAt:null,completedAt:null,scheduledDate:today,deadlineDate:today,ddayEnabled:false,scheduledStartMinute:600,scheduledEndMinute:615,sortKey:'001'};
 await h.call('mutation',{changes:[{entity:'tasks',value:{...base,id:'resize',title:'유트로핀 테스트'}},{entity:'tasks',value:{...base,id:'other',title:'겹치는 회의',scheduledEndMinute:630}}]});await h.close();p=await h.boot();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();
 await p.locator('.timetable-scroll').evaluate(e=>{e.scrollTop=9*60*1.4;});
 const block=p.locator('.timetable-block').filter({hasText:'유트로핀 테스트'}),handle=block.getByRole('button',{name:'유트로핀 테스트 종료 시간 조절'});
 const stretch=async(delta)=>{const b=await handle.boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2+delta*1.4,{steps:20});await p.mouse.up();};
 await stretch(45);await h.until(d=>d.tasks.find(t=>t.id==='resize').scheduledEndMinute===660);
 await p.waitForTimeout(400);await stretch(-45);await h.until(d=>d.tasks.find(t=>t.id==='resize').scheduledEndMinute===615);
 await p.waitForTimeout(400);await stretch(-30);const minimum=await h.until(d=>d.tasks.find(t=>t.id==='resize').scheduledEndMinute===615);assert.equal(minimum.tasks.find(t=>t.id==='resize').scheduledStartMinute,600);
 h.check('Short overlapping blocks resize longer and shorter across DOM reordering with a 15-minute minimum');
 await p.waitForTimeout(400);const b=await handle.boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2+63,{steps:15});await p.keyboard.press('Escape');await p.mouse.up();assert.equal((await h.snapshot()).tasks.find(t=>t.id==='resize').scheduledEndMinute,615);
 h.check('Escape cancels a resize without modifying the saved time');
 await p.waitForTimeout(400);const cancelBox=await handle.boundingBox();await p.mouse.move(cancelBox.x+20,cancelBox.y+2);await p.mouse.down();await p.mouse.move(cancelBox.x+20,cancelBox.y+44,{steps:10});
 await p.locator('.time-table').evaluate(e=>{assertCapture(e);function assertCapture(table){if(!table.hasPointerCapture(1))throw Error('Resize must capture the stable table');table.releasePointerCapture(1);}});
 await p.mouse.move(cancelBox.x+20,cancelBox.y+43);await p.waitForFunction(()=>!document.querySelector('.time-table.is-resizing'));await p.mouse.up();assert.equal((await h.snapshot()).tasks.find(t=>t.id==='resize').scheduledEndMinute,615);
 h.check('Losing pointer capture cancels the preview without saving or leaving resize active');
 await p.waitForTimeout(400);const r=await handle.boundingBox(),scroll=await p.locator('.timetable-scroll').boundingBox();const beforeScroll=await p.locator('.timetable-scroll').evaluate(e=>e.scrollTop);
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.mouse.move(r.x+r.width/2,scroll.y+scroll.height-4,{steps:20});await p.waitForTimeout(600);await p.mouse.up();
 const saved=await h.until(d=>d.tasks.find(t=>t.id==='resize').scheduledEndMinute>660);assert.ok(await p.locator('.timetable-scroll').evaluate(e=>e.scrollTop)>beforeScroll);
 const task=saved.tasks.find(t=>t.id==='resize');assert.equal(task.scheduledStartMinute,600);assert.equal(task.scheduledEndMinute%15,0);assert.equal(task.notes,base.notes);assert.equal(task.deadlineDate,today);assert.equal(saved.tasks.find(t=>t.id==='other').scheduledEndMinute,630);
 h.check('Resize auto-scrolls at the lower edge and saves the end time including scroll displacement');
 await h.screenshot('resize-overlap');await h.close();p=await h.boot();assert.deepEqual(await h.snapshot(),saved);assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');await h.close();}catch{}await h.report(error);throw error;}
