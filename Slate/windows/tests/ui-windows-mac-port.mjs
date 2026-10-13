import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.79';
const h=await nativeHarness('windows-mac-port');
try{
 let p=await h.boot();const stamp=new Date().toISOString();
 const today=await p.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const task={id:'windows-port-task',title:'Windows 이식 검증',categoryId:'windows-port-category',sectionId:null,sortKey:'001',notes:'Preserved memo',scheduledDate:today,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:today,ddayEnabled:true,completedAt:null,deletedAt:null,createdAt:stamp,updatedAt:stamp};
 await h.call('mutation',{changes:[{entity:'categories',value:{id:task.categoryId,name:'이식 검증',sortKey:'001',createdAt:stamp,updatedAt:stamp,deletedAt:null}},{entity:'tasks',value:task}]});await h.close();p=await h.boot();
 await p.emulateMedia({reducedMotion:'reduce'});
 const nav=name=>p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name});
 await nav(/^Time Table/).click();const chip=p.locator('.timetable-task-chip').filter({hasText:task.title});await chip.dblclick();
 assert.equal(await p.locator('.detail-polished').count(),1);assert.equal(await p.locator('.inline-task-editor').count(),0);
 await p.getByRole('textbox',{name:'메모',exact:true}).focus();await p.keyboard.press('Control+Shift+L');const composer=p.getByRole('textbox',{name:'새 하위 할 일',exact:true});await composer.fill('Windows 하위 단계');await composer.press('Enter');
 await h.until(d=>d.tasks.find(t=>t.id===task.id).notes.includes('Windows 하위 단계'));
 await p.getByRole('textbox',{name:'하위 할 일 1 제목',exact:true}).press('Control+k');
 const edited=(await h.until(d=>d.tasks.find(t=>t.id===task.id).notes.includes('"completed":true'))).tasks.find(t=>t.id===task.id);
 assert.equal(edited.completedAt,null);assert(edited.notes.includes('Preserved memo'));
 await p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();h.check('Native task details/checklist save through SQLite without completing the parent or losing its memo');
 await p.locator('.timetable-scroll').evaluate(e=>e.scrollTop=7*60*1.4);
 await chip.dragTo(p.getByRole('button',{name:'09:00에 새 할 일',exact:true}),{sourcePosition:{x:25,y:15},targetPosition:{x:20,y:2}});
 const placed=(await h.until(d=>d.tasks.find(t=>t.id===task.id).scheduledStartMinute===540)).tasks.find(t=>t.id===task.id);assert.equal(placed.scheduledEndMinute,570);
 const divider=p.locator('.timetable-lane-divider');await divider.focus();await p.keyboard.press('ArrowLeft');assert.equal(await divider.getAttribute('aria-valuenow'),'48');
 // The drag handler intentionally suppresses clicks for 350 ms after a drop.
 await p.waitForTimeout(400);await p.getByRole('button',{name:'할 일 접기',exact:true}).click();assert.equal(await p.locator('.timetable-unplaced').isVisible(),false);await p.getByRole('button',{name:'할 일 펼치기',exact:true}).click();
 h.check('Native timetable supports 30-minute task placement, lane resizing and planning-panel collapse');
 await nav(/^D-Day/).click();await p.getByRole('tablist',{name:'D-Day 보기'}).getByRole('tab',{name:'캘린더',exact:true}).click();assert(await p.locator('[data-dday-bar="windows-port-task"]').count()>0);await h.screenshot('windows-dday-calendar');
 h.check('D-Day Calendar renders the persisted Windows reference');
 await nav(/^Time Table/).click();await p.locator('.timetable-block').filter({hasText:task.title}).click();await p.keyboard.press('Control+Backspace');await h.until(d=>!!d.tasks.find(t=>t.id===task.id).deletedAt);
 await p.getByRole('button',{name:/^복구함/}).first().click();await p.getByRole('button',{name:task.title+' 복원',exact:true}).click();
 const restored=(await h.until(d=>d.tasks.find(t=>t.id===task.id).deletedAt===null)).tasks.find(t=>t.id===task.id);assert.equal(restored.scheduledStartMinute,540);assert.equal(restored.categoryId,task.categoryId);assert.equal(restored.notes,edited.notes);
 h.check('Recovery restores the same task with native category, checklist and time placement intact');
 const meta=await h.call('metadata');assert.equal(meta.version,'0.6.79');assert.deepEqual(h.errors,[]);await h.close();p=await h.boot();assert.equal((await h.snapshot()).tasks.find(t=>t.id===task.id).notes,edited.notes);
 h.check('Windows metadata and task edits survive app restart');await h.close();await h.report();
}catch(e){try{await h.screenshot('failure');}catch{}await h.report(e);try{await h.close();}catch{}throw e;}
