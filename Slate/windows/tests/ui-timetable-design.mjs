import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.27';
const h=await nativeHarness('timetable-design');
try{
 let p=await h.boot();
 const today=await p.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const yesterday=await p.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const base={categoryId:'inbox',sectionId:null,notes:'preserve notes',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),deletedAt:null,completedAt:null,scheduledDate:today,deadlineDate:null,ddayEnabled:false,scheduledStartMinute:null,scheduledEndMinute:null};
 const tasks=[{...base,id:'design-today',title:'발표 자료 수정',sortKey:'001'},{...base,id:'design-overdue',title:'데이터 정리',sortKey:'002',scheduledDate:yesterday},{...base,id:'design-placed',title:'논문 읽기',sortKey:'003',scheduledStartMinute:540,scheduledEndMinute:600}];
 await h.call('mutation',{changes:tasks.map(value=>({entity:'tasks',value}))});await h.close();p=await h.boot();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();
 assert.equal(await p.getByRole('heading',{name:'Time Table',exact:true}).count(),0);
 assert.equal(await p.locator('.timetable-column-headings').innerText(),'Google Calendar\n오늘 할 일');
 assert.equal(await p.locator('.timetable-inbox-group').count(),2);
 assert.equal(await p.locator('.timetable-task-chip').count(),3);
 for(const row of await p.locator('.timetable-task-chip').all()){const box=await row.boundingBox();assert.ok(box.height>=44&&box.height<=52,`Compact height ${box.height}`);}
 h.check('Compact 48px rows, date groups and two lane headings replace the oversized header/cards');
 const chip=p.locator('.timetable-task-chip').filter({hasText:'발표 자료 수정'}),grid=await p.locator('.timetable-grid').boundingBox(),slot=await p.getByRole('button',{name:'08:00에 새 할 일',exact:true}).boundingBox();
 const src=await chip.boundingBox();await p.mouse.move(src.x+30,src.y+20);await p.mouse.down();await p.mouse.move(grid.x+grid.width/4,slot.y+2,{steps:15});await p.mouse.up();
 assert.equal((await h.snapshot()).tasks.find(t=>t.id==='design-today').scheduledStartMinute,null);
 await p.waitForTimeout(400);
 await chip.dragTo(p.getByRole('button',{name:'08:00에 새 할 일',exact:true}),{sourcePosition:{x:30,y:20},targetPosition:{x:20,y:2}});
 await h.until(d=>d.tasks.find(t=>t.id==='design-today').scheduledStartMinute===480);
 assert.equal((await h.snapshot()).tasks.find(t=>t.id==='design-today').scheduledEndMinute,510);
 const taskBlock=p.locator('.timetable-block').filter({hasText:'발표 자료 수정'}),blockBox=await taskBlock.boundingBox();
 assert.ok(blockBox.x>=grid.x+grid.width/2);assert.ok(blockBox.width<=grid.width/2);
 for(const child of [taskBlock.locator('strong'),taskBlock.locator(':scope > span')]){const bounds=await child.boundingBox();assert.ok(bounds.y>=blockBox.y&&bounds.y+bounds.height<=blockBox.y+blockBox.height-5,'30-minute block content fits above the resize handle');}
 const nowBadge=await p.locator('.timetable-now > span').last().boundingBox();assert.ok(nowBadge.x+nowBadge.width<=grid.x+1,'Current time label stays on the time axis');
 h.check('New drops last 30 minutes; title and time fit fully, and current-time badge stays clear of task text');
 await p.waitForTimeout(400);await taskBlock.dragTo(p.getByRole('button',{name:'08:30에 새 할 일',exact:true}),{sourcePosition:{x:15,y:4},targetPosition:{x:20,y:2}});
 await h.until(d=>d.tasks.find(t=>t.id==='design-today').scheduledStartMinute===510);
 assert.equal((await h.snapshot()).tasks.find(t=>t.id==='design-today').scheduledEndMinute,540);h.check('Moving a placed half-hour block preserves its duration');
 h.check('Google lane rejects task drops; task lane snaps to 08:00 and occupies only the right half');
 await p.waitForTimeout(400);await p.getByRole('button',{name:'미배치만',exact:true}).click();assert.equal(await p.locator('.timetable-task-chip').count(),1);await p.getByRole('button',{name:'전체',exact:true}).click();
 await h.screenshot('compact-two-lane-workspace');
 await taskBlock.click({button:'right'});await p.getByLabel('할 일 제목 수정',{exact:true}).waitFor();h.check('Right-click properties and compact filters remain functional');
 await p.getByLabel('상세 패널 닫기',{exact:true}).click();
 const saved=await h.snapshot();await h.close();p=await h.boot();assert.deepEqual(await h.snapshot(),saved);assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');await h.close();}catch{}await h.report(error);throw error;}
