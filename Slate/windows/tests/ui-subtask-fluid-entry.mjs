import assert from 'node:assert/strict';
import path from 'node:path';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.144';
const h=await nativeHarness('subtask-fluid-entry'),marker='\n\n<!-- slate-subtasks:v1 -->\n';
let p;
const stamp=new Date().toISOString(),memo='Synthetic memo\n\n<!-- slate-priority:v1 -->\n{"important":true,"urgent":false}\n\n<!-- slate-tags:v1 -->\n["Research"]';
const seed=[{id:'first',title:'Synthetic first',completed:true},{id:'second',title:'Synthetic second',completed:false}];
const task={id:'fluid-parent',title:'Synthetic fluid checklist',categoryId:'inbox',sectionId:null,sortKey:'001',notes:memo+marker+JSON.stringify(seed),scheduledDate:'2026-10-27',scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:'2026-11-10',ddayEnabled:true,completedAt:null,deletedAt:null,createdAt:stamp,updatedAt:stamp};
const composer=()=>p.getByRole('textbox',{name:'새 하위 할 일',exact:true}),row=id=>p.locator(`[data-subtask-id="${id}"] textarea`);
const saved=async(id=task.id)=>(await h.snapshot()).tasks.find(t=>t.id===id),items=t=>JSON.parse(t.notes.split(marker)[1]),titles=async()=>items(await saved()).map(i=>i.title);
const open=async(id=task.id)=>{await p.locator('[data-global-action=inbox]').click();await p.locator(`[data-task-id="${id}"]`).click();await p.keyboard.press('Control+Enter');await composer().waitFor();};
const paste=async(locator,text)=>locator.evaluate((el,text)=>{const data=new DataTransfer();data.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));},text);
try{
 p=await h.boot();assert.equal((await h.call('metadata')).version,process.env.SLATE_UI_RELEASE.replace('release-v',''));
 const full={...task,id:'full-parent',title:'Synthetic limit checklist',sortKey:'002',notes:memo+marker+JSON.stringify(Array.from({length:99},(_,i)=>({id:'limit-'+i,title:'Existing '+i,completed:false})))};
 await h.call('mutation',{changes:[task,full].map(value=>({entity:'tasks',value}))});await h.close();p=await h.boot();await open();
 for(const title of ['연속 입력 하나','Next line','次の項目']){await composer().fill(title);await composer().press('Enter');assert(await composer().evaluate(el=>el===document.activeElement));assert.equal(await composer().inputValue(),'');}
 await h.until(d=>items(d.tasks.find(t=>t.id===task.id)).length===5);assert.deepEqual((await titles()).slice(2),['연속 입력 하나','Next line','次の項目']);assert.equal(await p.locator('.subtask-submit').count(),0);
 h.check('Enter continuously adds native-looking checklist rows without an Add button or focus loss');

 await composer().fill('Saved on blur');await p.getByRole('textbox',{name:'메모',exact:true}).click();await h.until(d=>d.tasks.find(t=>t.id===task.id).notes.includes('Saved on blur'));assert.equal((await titles()).filter(t=>t==='Saved on blur').length,1);
 await composer().fill('Cancelled draft');await composer().press('Escape');assert(!(await titles()).includes('Cancelled draft'));await composer().focus();await composer().press('Enter');assert(!(await composer().evaluate(el=>el===document.activeElement)));assert.equal(items(await saved()).length,6);
 await composer().focus();await composer().press('Backspace');const last=items(await saved()).at(-1);assert(await row(last.id).evaluate(el=>el===document.activeElement&&el.selectionStart===el.value.length));
 h.check('Blur saves once; Escape cancels the draft; empty Enter exits and Backspace returns to the previous item');

 await row('first').focus();await row('first').press('Control+n');await composer().fill('Appended from first row');await composer().press('Enter');await h.until(d=>d.tasks.find(t=>t.id===task.id).notes.includes('Appended from first row'));assert.deepEqual((await titles()).slice(0,2),['Synthetic first','Synthetic second']);assert.equal((await titles()).at(-1),'Appended from first row');
 await composer().evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true})));assert(await composer().evaluate(el=>el===document.activeElement));
 await composer().press('Escape');await row('second').press('Control+k');await h.until(d=>items(d.tasks.find(t=>t.id===task.id)).find(i=>i.id==='second').completed);assert.equal((await saved()).completedAt,null);
 h.check('Ctrl N uses the bottom composer; IME Enter and independent Ctrl K completion retain their existing behavior');

 await composer().focus();await paste(composer(),'Pasted one\nPasted two\n\nPasted three');await h.until(d=>d.tasks.find(t=>t.id===task.id).notes.includes('Pasted three'));let list=items(await saved());assert.deepEqual(list.slice(-3).map(i=>i.title),['Pasted one','Pasted two','Pasted three']);assert(await row(list.at(-1).id).evaluate(el=>el===document.activeElement));
 await row('second').focus();await row('second').evaluate(el=>el.setSelectionRange(0,el.value.length));await paste(row('second'),'Replacement first\nReplacement next');await h.until(d=>d.tasks.find(t=>t.id===task.id).notes.includes('Replacement next'));list=items(await saved());const second=list.findIndex(i=>i.id==='second');assert.deepEqual(list.slice(second,second+2).map(i=>i.title),['Replacement first','Replacement next']);assert.equal(list[second].completed,true);
 h.check('Multiline paste adds separate rows in order, preserving the replaced row ID and completion');

 const long='A naturally wrapping checklist item with enough words to extend across multiple visual lines. '.repeat(3);
 await row('first').fill(long);await row('first').evaluate(el=>el.setSelectionRange(15,15));await row('first').press('ArrowDown');assert(await row('first').evaluate(el=>el===document.activeElement));
 assert(await row('first').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.clientHeight>45&&getComputedStyle(el).borderTopWidth==='0px'));
 await row('first').evaluate(el=>el.setSelectionRange(el.value.length,el.value.length));await row('first').press('Shift+Enter');await row('first').pressSequentially('Second paragraph');await h.until(d=>items(d.tasks.find(t=>t.id===task.id)).find(i=>i.id==='first').title.includes('\nSecond paragraph'));
 h.check('Long text grows and wraps inline; normal cursor movement and Shift Enter do not jump to another item');

 await p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();await open(full.id);const before=(await saved(full.id)).notes;await paste(composer(),'Would exceed one\nWould exceed two');await p.getByRole('alert').filter({hasText:'하위 할 일은 총 100개'}).waitFor();assert.equal((await saved(full.id)).notes,before);
 await composer().fill('Hundredth item');await composer().press('Enter');await h.until(d=>items(d.tasks.find(t=>t.id===full.id)).length===100);const final=items(await saved(full.id)).at(-1);assert(await row(final.id).evaluate(el=>el===document.activeElement));
 h.check('Oversized paste is rejected whole; the hundredth item saves and receives focus instead of a disabled input');

 await p.getByRole('button',{name:'상세 패널 닫기',exact:true}).click();await open();await composer().fill('Retry synthetic save');
 await p.evaluate(()=>{window.failOne=true;window.__SLATE_TEST_BRIDGE__=async(method,args)=>{if(method==='mutation'&&window.failOne){window.failOne=false;throw new Error('Synthetic write failure');}return window.testBridge(method,args);};});await composer().press('Enter');await p.locator('.checklist-retry').waitFor();assert(!(await titles()).includes('Retry synthetic save'));await p.locator('.checklist-retry').click();await h.until(d=>d.tasks.find(t=>t.id===task.id).notes.includes('Retry synthetic save'));
 h.check('A failed add retains its visible text and saves successfully through the existing retry action');

 for(const theme of ['Zeus','Artemis']){await p.locator('.myth-identity').click();await p.getByRole('button',{name:theme+' 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await row('first').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(h.run,'fluid-'+theme+'.png')});}
 await p.setViewportSize({width:800,height:700});assert(await row('first').evaluate(el=>{const r=el.getBoundingClientRect();return r.width>80&&r.right<=innerWidth;}));
 const persisted=await saved();assert(persisted.notes.startsWith(memo+marker));for(const key of ['title','categoryId','sectionId','scheduledDate','scheduledStartMinute','scheduledEndMinute','deadlineDate','ddayEnabled','completedAt'])assert.deepEqual(persisted[key],task[key]);assert.equal(items(persisted).find(i=>i.id==='first').completed,true);
 await h.close();p=await h.boot();await open();assert.equal((await saved()).notes,persisted.notes);assert.equal((await h.snapshot()).tasks.length,2);assert.deepEqual(h.errors,[]);
 h.check('Light/dark and narrow layouts remain readable; memo, tags, priority, dates and the checklist survive restart');await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
