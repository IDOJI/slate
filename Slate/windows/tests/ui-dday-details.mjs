import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.97';
const h=await nativeHarness('dday-details');
try{
 let p=await h.boot();assert.equal((await h.call('metadata')).version,process.env.SLATE_UI_RELEASE.replace('release-v',''));
 const today=await p.evaluate(()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}),now=new Date().toISOString();
 const tasks=['alpha','beta'].map((id,i)=>({id,title:`Reference ${id}`,notes:`Notes ${id}`,categoryId:'inbox',sectionId:null,sortKey:String(i+1).padStart(30,'0'),scheduledDate:today,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:today,ddayEnabled:true,completedAt:null,deletedAt:null,createdAt:now,updatedAt:now}));
 await h.call('mutation',{changes:tasks.map(value=>({entity:'tasks',value}))});await h.close();p=await h.boot();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^D-Day/}).click();
 const before=(await h.snapshot()).tasks,row=id=>p.locator(`.task-row[data-task-id="${id}"]`),title=()=>p.getByRole('textbox',{name:'할 일 제목 수정',exact:true});
 const detail=async expected=>{await title().waitFor();assert.equal(await title().inputValue(),expected);assert.equal(await p.getByRole('menu').count(),0);assert.equal(await p.getByRole('complementary',{name:'D-Day 자세히',exact:true}).count(),1);};
 const close=()=>p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();
 await row('alpha').click({button:'right'});await detail('Reference alpha');await close();
 await row('beta').locator('.task-text>span').click({button:'right'});await detail('Reference beta');await close();h.check('Right-clicking the row or title opens the matching D-Day editor directly without a menu');
 await row('alpha').locator('..').locator('.timeline-track').click({button:'right'});await detail('Reference alpha');await close();
 await row('beta').locator('..').locator('.timeline-values').click({button:'right'});await detail('Reference beta');await close();h.check('Timeline bar and reference-date right-clicks also open details');
 await row('beta').focus();await p.keyboard.press('Shift+F10');await detail('Reference beta');await close();h.check('Keyboard context action opens the same editor');
 await row('alpha').getByRole('button',{name:'Reference alpha D-Day 항목 메뉴',exact:true}).click();await p.getByRole('menuitem',{name:'D-Day에서 제외…',exact:true}).waitFor();await p.getByRole('menuitem',{name:'상세 편집',exact:true}).click();await detail('Reference alpha');await close();h.check('Explicit ellipsis menu keeps edit and removal actions');
 await p.getByRole('tablist',{name:'D-Day 보기'}).getByRole('tab',{name:'캘린더',exact:true}).click();
 const bar=id=>p.locator(`[data-dday-bar="${id}"]`).first();
 await bar('alpha').click({button:'right'});await detail('Reference alpha');await bar('beta').click({button:'right'});await detail('Reference beta');await close();
 await bar('alpha').focus();await p.keyboard.press('Shift+F10');await detail('Reference alpha');h.check('Calendar right-click switches to the matching task; keyboard action opens details too');
 assert.deepEqual((await h.snapshot()).tasks,before);await title().fill('Edited reference');await p.getByRole('textbox',{name:'메모',exact:true}).fill('Edited notes');await close();
 await h.until(data=>data.tasks.some(task=>task.id==='alpha'&&task.title==='Edited reference'&&task.notes==='Edited notes'));
 await h.close();p=await h.boot();const saved=(await h.snapshot()).tasks.find(task=>task.id==='alpha');assert.equal(saved.title,'Edited reference');assert.equal(saved.notes,'Edited notes');assert.equal(saved.deadlineDate,today);assert.equal(saved.ddayEnabled,true);assert.deepEqual(h.errors,[]);h.check('Opening does not mutate tasks; detail edits persist across restart without changing D-Day state or reference date');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
