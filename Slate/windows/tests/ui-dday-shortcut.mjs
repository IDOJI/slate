import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.148';
const h=await nativeHarness('dday-shortcut');
let p;
const nav=id=>p.locator(`[data-global-action="${id}"]`),row=id=>p.locator(`[data-task-id="${id}"]`);
const isDday=()=>p.waitForFunction(()=>document.querySelector('[data-global-action=dday]')?.getAttribute('aria-current')==='page');
const notDday=async()=>assert.notEqual(await nav('dday').getAttribute('aria-current'),'page');
const blur=()=>p.evaluate(()=>document.activeElement?.blur());
try{
 p=await h.boot();assert.equal((await h.call('metadata')).version,process.env.SLATE_UI_RELEASE.replace('release-v',''));
 const stamp=new Date().toISOString(),today=await p.evaluate(()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');});
 const category={id:'shortcut-project',name:'Synthetic Shortcut Project',sortKey:'001',createdAt:stamp,updatedAt:stamp,deletedAt:null};
 const task={id:'shortcut-plain',title:'Synthetic plain task',categoryId:category.id,sectionId:null,sortKey:'001',notes:'Synthetic memo',scheduledDate:today,scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:stamp,updatedAt:stamp};
 const dday={...task,id:'shortcut-dday',title:'Synthetic D-Day task',sortKey:'002',ddayEnabled:true,deadlineDate:today};
 await h.call('mutation',{changes:[{entity:'categories',value:category},...[task,dday].map(value=>({entity:'tasks',value}))]});await h.close();p=await h.boot();const baseline=await h.snapshot(),pending=(await h.call('metadata')).pendingCount;
 const project=()=>p.locator(`[data-category-id="${category.id}"]`).click();
 for(const view of ['inbox','today','upcoming','calendar','timetable','matrix','routines','attachments']){await nav(view).click();await blur();await p.keyboard.press('Control+d');await isDday();}
 await project();await p.keyboard.press('Control+d');await isDday();assert.deepEqual(await h.snapshot(),baseline);assert.equal((await h.call('metadata')).pendingCount,pending);
 h.check('Ctrl+D opens D-Day from projects and every workspace destination without a selected task or stored-data changes');
 await project();await row(task.id).click();await p.keyboard.press('Control+d');await isDday();assert.equal((await h.snapshot()).tasks.find(t=>t.id===task.id).ddayEnabled,false);
 await row(dday.id).click();await p.keyboard.press('Control+d');await isDday();assert.deepEqual(await h.snapshot(),baseline);
 await p.getByRole('tab',{name:'캘린더',exact:true}).click();await nav('inbox').click();await p.keyboard.press('Control+d');await isDday();assert.equal(await p.getByRole('tab',{name:'캘린더',exact:true}).getAttribute('aria-selected'),'true');
 h.check('Selected tasks retain D-Day flags/deadlines; the shortcut keeps the saved calendar/timeline preference');
 await nav('inbox').click();await p.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'ㅇ',code:'KeyD',ctrlKey:true,bubbles:true,cancelable:true})));await isDday();
 for(const patch of [{ctrlKey:false},{shiftKey:true},{altKey:true},{isComposing:true},{keyCode:229},{repeat:true}]){await nav('inbox').click();await p.evaluate(patch=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'d',code:'KeyD',ctrlKey:true,bubbles:true,cancelable:true,...patch})),patch);await notDday();}
 h.check('The physical D key works with Korean layout; plain keys, extra modifiers, IME and held-key repeats leave the page unchanged');
 await project();await row(task.id).click();await p.keyboard.press('Control+n');const draft=p.getByRole('combobox',{name:'새 할 일 제목',exact:true});await draft.fill('Synthetic preserved draft');await p.keyboard.press('Control+d');await notDday();assert.equal(await draft.inputValue(),'Synthetic preserved draft');await draft.press('Escape');
 await row(task.id).dblclick();const inline=p.getByRole('combobox',{name:'할 일 바로 수정',exact:true});await inline.fill('Synthetic inline draft');await p.keyboard.press('Control+d');await notDday();assert.equal(await inline.inputValue(),'Synthetic inline draft');await inline.press('Escape');
 await row(task.id).click({button:'right',position:{x:70,y:20}});await p.getByRole('textbox',{name:'메모',exact:true}).focus();await p.keyboard.press('Control+d');await notDday();assert.equal(await p.getByRole('textbox',{name:'메모',exact:true}).inputValue(),task.notes);await p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();
 await nav('search').click();const search=p.getByRole('combobox',{name:'할 일 검색',exact:true});await search.fill('Synthetic');await p.keyboard.press('Control+d');await notDday();assert.equal(await search.inputValue(),'Synthetic');await search.press('Escape');assert.deepEqual(await h.snapshot(),baseline);
 h.check('New-task, inline, memo and search input keep their text and current page when Ctrl+D is pressed');
 await p.locator('.sidebar-settings').click();await p.getByRole('tab',{name:'단축키',exact:true}).click();const shortcut=p.locator('.shortcut-line').filter({has:p.locator('kbd').filter({hasText:/^Ctrl \+ D$/})});assert.equal(await shortcut.count(),1);assert((await shortcut.innerText()).includes('D-Day 화면으로 이동'));await p.keyboard.press('Control+d');assert.equal(await p.locator('.settings-dialog').count(),1);await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await notDday();
 await project();await row(task.id).getByRole('button',{name:task.title+' D-Day 등록',exact:true}).click();await h.until(data=>data.tasks.find(t=>t.id===task.id).ddayEnabled);await row(task.id).getByRole('button',{name:task.title+' D-Day 해제',exact:true}).click();await h.until(data=>!data.tasks.find(t=>t.id===task.id).ddayEnabled);
 h.check('Settings describes Ctrl+D as navigation, dialogs stay open, and flag buttons still register/unregister D-Day');
 const durable=await h.snapshot();await h.close();p=await h.boot();await nav('inbox').click();await p.keyboard.press('Control+d');await isDday();assert.equal(await p.getByRole('tab',{name:'캘린더',exact:true}).getAttribute('aria-selected'),'true');assert.deepEqual(await h.snapshot(),durable);assert.deepEqual(h.errors,[]);await h.close();
 h.check('The shortcut and calendar preference work after restart without JavaScript errors');await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
