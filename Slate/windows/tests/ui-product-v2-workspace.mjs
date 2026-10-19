import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';

// Uses only the native harness's isolated synthetic database/WebView profile.
// Never run in parallel with another native UI suite (shared test port 19371).
process.env.SLATE_UI_RELEASE??='release-v0.6.120';
const h=await nativeHarness('product-v2-workspace');
const A='v2-research',B='v2-personal',L1='v2-literature',L2='v2-analysis',MOVE='v2-move',HOME='v2-home';
const TRANSFER='v2-transfer',PARENT_ONLY='v2-parent-only',PARENT_ALL='v2-parent-all',CONFLICT='v2-density-00';
const created='2026-10-19T00:00:00.000Z',subtaskMarker='\n\n<!-- slate-subtasks:v1 -->\n';
const base=(id,sort=1)=>({id,sortKey:String(sort).padStart(30,'0'),createdAt:created,updatedAt:created,deletedAt:null});
const category=(id,name,sort)=>({...base(id,sort),name});
const section=(id,categoryId,name,sort)=>({...base(id,sort),categoryId,name});
const notes=(memo,subtasks=[])=>memo+(subtasks.length?subtaskMarker+JSON.stringify(subtasks):'');
const children=raw=>raw.includes(subtaskMarker)?JSON.parse(raw.slice(raw.lastIndexOf(subtaskMarker)+subtaskMarker.length)):[];
const task=(id,categoryId,sectionId,title,sort=1,extra={})=>({...base(id,sort),categoryId,sectionId,title,notes:`Synthetic memo for ${id}`,scheduledDate:'2026-10-19',scheduledStartMinute:600,scheduledEndMinute:630,deadlineDate:'2026-10-25',ddayEnabled:false,completedAt:null,...extra});
const stableTask=t=>Object.fromEntries(Object.entries(t).filter(([key])=>!['categoryId','updatedAt'].includes(key)));

let p;
const row=id=>p.locator(`.task-row[data-task-id="${id}"]`);
const area=id=>p.locator(`[data-category-id="${id}"]`);
const list=id=>p.locator(`[data-sidebar-section-id="${id}"]`);
const detail=()=>p.locator('.detail-panel');
const taskFrom=async id=>(await h.snapshot()).tasks.find(t=>t.id===id);
async function openTask(id){await row(id).click();await p.keyboard.press('Control+Enter');await detail().waitFor();}
async function closeDetail(){if(await detail().count())await detail().getByRole('button',{name:'상세 패널 닫기',exact:true}).click();await detail().waitFor({state:'hidden'});}
async function blur(){await p.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());}
async function openHistory(){await closeDetail();await p.locator('.sidebar-settings').click();const settings=p.getByRole('dialog',{name:'설정',exact:true});await settings.getByRole('tab',{name:'기록',exact:true}).click();await settings.locator('.settings-operations').click();const dialog=p.getByRole('dialog',{name:'변경 기록',exact:true});await dialog.waitFor();await dialog.locator('ol').waitFor();return dialog;}
async function closeDialog(){await p.getByRole('dialog').getByRole('button',{name:'닫기',exact:true}).click();await p.getByRole('dialog').waitFor({state:'hidden'});}
async function createQuick(title){await blur();await p.keyboard.press('Control+n');const input=p.getByRole('combobox',{name:'새 할 일 제목',exact:true});await input.fill(title);await input.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===title&&!t.deletedAt));await input.waitFor({state:'hidden'});}
async function installFault(mode){
 await p.evaluate(({mode,transfer,conflict,listA,subtaskMarker})=>{
  window.__workspaceFault={mode,calls:[],triggered:false,externalNotes:null};
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
   const fault=window.__workspaceFault;
   if(method==='mutation'){
    const entry=args.changes?.find(c=>c.entity==='tasks'&&c.value.id===(mode==='pairing'?transfer:conflict));
    if(mode==='pairing'&&entry&&!fault.triggered){
     fault.triggered=true;const broken=structuredClone(args);broken.changes.find(c=>c.entity==='tasks'&&c.value.id===transfer).value.sectionId=listA;
     // Run the real native transaction with an impossible area/list pair.
     return window.testBridge(method,broken);
    }
    if(mode==='notes-conflict'&&entry&&!fault.triggered){
     fault.triggered=true;const current=(await window.testBridge('snapshot')).tasks.find(t=>t.id===conflict);
     const suffix=current.notes.includes(subtaskMarker)?current.notes.slice(current.notes.lastIndexOf(subtaskMarker)):'';
     fault.externalNotes='Concurrent editor memo; keep this value'+suffix;
     await window.testBridge('mutation',{clientCommandId:crypto.randomUUID(),recordHistory:false,changes:[{entity:'tasks',before:current,value:{...current,notes:fault.externalNotes}}]});
     return window.testBridge(method,args);
    }
    const lost=args.changes?.some(c=>c.entity==='tasks'&&c.value.title==='Lost reply task');
    if(mode==='lost-reply'&&lost){
     fault.calls.push(JSON.stringify(args));const result=await window.testBridge(method,args);
     if(!fault.triggered){fault.triggered=true;throw Error('UNKNOWN_RESPONSE: synthetic reply lost after commit');}
     return result;
    }
   }
   return window.testBridge(method,args);
  };
 },{mode,transfer:TRANSFER,conflict:CONFLICT,listA:L1,subtaskMarker});
}
async function clearFault(){await p.evaluate(()=>{delete window.__SLATE_TEST_BRIDGE__;});}

try{
 p=await h.boot();const metadata=await h.call('metadata');assert.equal(metadata.version,'0.6.120');assert.equal(metadata.capabilities.commands,1);
 const categories=[category(A,'Research',1),category(B,'Personal',2)];
 const sections=[section(L1,A,'Literature',1),section(L2,A,'Analysis',2),section(MOVE,A,'Move bundle',3),section(HOME,B,'Home',1)];
 const density=Array.from({length:36},(_,i)=>task(`v2-density-${String(i).padStart(2,'0')}`,A,i<24?L1:L2,`${String(i+1).padStart(2,'0')} Research task — synthetic study ${i+1}`,i+1,{scheduledStartMinute:null,scheduledEndMinute:null}));
 const subtasks=[{id:'child-a',title:'Review methods',completed:false},{id:'child-b',title:'Check figures',completed:false}];
 const richMemo='Keep original memo\n\n<!-- slate-priority:v1 -->\n{"important":false,"urgent":true}\n\n<!-- slate-tags:v1 -->\n["Research"]';
 const parents=[task(PARENT_ONLY,A,L1,'Parent only completion',50,{notes:notes(richMemo,subtasks)}),task(PARENT_ALL,A,L1,'Parent and children completion',51,{notes:notes(richMemo,subtasks)})];
 const transfer=task(TRANSFER,A,L1,'Move one task',52,{notes:notes('Keep transfer memo',[{id:'transfer-child',title:'Retained child',completed:false}])});
 const bundle=[task('v2-move-open',A,MOVE,'Bundle open task',60,{notes:'Keep original attachment reference: synthetic-attachment-id'}),task('v2-move-complete',A,MOVE,'Bundle completed task',61,{completedAt:'2026-10-18T11:00:00.000Z'}),task('v2-move-trash',A,MOVE,'Bundle trashed task',62,{deletedAt:'2026-10-18T12:00:00.000Z'})];
 const homeTask=task('v2-home-task',B,HOME,'Personal task remains separate',70);
 const seeded=[...density,...parents,transfer,...bundle,homeTask];assert.equal(seeded.length,43);
 await h.call('mutation',{clientCommandId:'workspace-fixture',recordHistory:false,changes:[...categories.map(value=>({entity:'categories',before:null,value})),...sections.map(value=>({entity:'sections',before:null,value})),...seeded.map(value=>({entity:'tasks',before:null,value}))]});
 await h.call('settings.set',{key:'ui.completedDisplay',value:'strike'});
 await h.close();p=await h.boot();await p.setViewportSize({width:1280,height:800});
 await area(A).click();await row(CONFLICT).waitFor();
 assert.equal(await p.locator('.task-row').count(),41);assert.equal(await row('v2-home-task').count(),0);
 await list(L1).click();await p.locator('.v2-list-back').waitFor();assert.equal(await p.locator('.task-row').count(),27);assert.equal(await row('v2-density-24').count(),0);assert.equal(await row('v2-move-open').count(),0);
 await p.locator('.v2-list-back').click();await row('v2-density-24').waitFor();assert.equal(await p.locator('.task-row').count(),41);
 h.check('Area and nested list navigation show exactly the scoped tasks; returning to the area restores all 41 visible tasks');

 const originalTransfer=await taskFrom(TRANSFER);
 await assert.rejects(()=>h.call('mutation',{clientCommandId:'reject-impossible-pair',changes:[{entity:'tasks',before:originalTransfer,value:{...originalTransfer,categoryId:B,sectionId:L1}}]}),/일치하지|섹션|카테고리/);
 assert.deepEqual(await taskFrom(TRANSFER),originalTransfer);
 await openTask(TRANSFER);const classification=detail().locator('.organization-detail');
 await classification.getByLabel('영역 선택',{exact:true}).selectOption(B);
 assert.equal(await classification.getByLabel('목록 선택',{exact:true}).inputValue(),'');
 assert.deepEqual(await classification.getByLabel('목록 선택',{exact:true}).locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),['',HOME]);
 await classification.getByLabel('목록 선택',{exact:true}).selectOption(HOME);
 assert.equal((await taskFrom(TRANSFER)).categoryId,A,'Choosing a draft destination must not persist it before Apply');
 await installFault('pairing');await classification.getByRole('button',{name:'소속 적용',exact:true}).click();await classification.locator('.detail-field-error').waitFor();
 assert.equal(await classification.getByLabel('영역 선택',{exact:true}).inputValue(),B);assert.equal(await classification.getByLabel('목록 선택',{exact:true}).inputValue(),HOME);assert.deepEqual(await taskFrom(TRANSFER),originalTransfer);
 await clearFault();await classification.getByRole('button',{name:'소속 적용',exact:true}).click();await h.until(d=>d.tasks.find(t=>t.id===TRANSFER).sectionId===HOME);
 const transferred=await taskFrom(TRANSFER);assert.deepEqual({...transferred,categoryId:originalTransfer.categoryId,sectionId:originalTransfer.sectionId,updatedAt:originalTransfer.updatedAt},originalTransfer);
 await closeDetail();h.check('Dependent destination lists reset correctly; native relationship rejection retains the draft; explicit retry saves only the chosen membership');

 await area(A).click();await list(MOVE).click({button:'right'});await p.getByRole('menuitem',{name:'다른 영역으로 이동…',exact:true}).click();const moveDialog=p.getByRole('dialog',{name:'목록 이동',exact:true});await moveDialog.waitFor();
 assert.match(await moveDialog.innerText(),/미완료 1개 · 완료 1개 · 휴지통 1개/);
 await moveDialog.getByLabel('이동할 영역',{exact:true}).selectOption(B);await moveDialog.getByLabel('이동 후 목록 이름',{exact:true}).fill('Moved bundle');
 assert.match(await moveDialog.locator('.move-destination').innerText(),/Personal.*Moved bundle/);
 const beforeMove=await h.snapshot();await moveDialog.getByRole('button',{name:'이동',exact:true}).click();await moveDialog.waitFor({state:'hidden'});const moved=await h.until(d=>d.sections.find(s=>s.id===MOVE).categoryId===B);
 for(const old of beforeMove.tasks.filter(t=>t.sectionId===MOVE)){const next=moved.tasks.find(t=>t.id===old.id);assert.equal(next.categoryId,B);assert.deepEqual(stableTask(next),stableTask(old));}
 assert.equal(moved.tasks.find(t=>t.id==='v2-move-trash').deletedAt,'2026-10-18T12:00:00.000Z');
 assert.equal(moved.sections.find(s=>s.id===MOVE).name,'Moved bundle');
 assert.equal(await list(MOVE).getAttribute('aria-current'),'page');h.check('Local list move previews open/completed/trashed counts and moves every child atomically without changing IDs, dates, notes or tombstones');

 let history=await openHistory();let moveHistory=history.locator('li').filter({has:p.getByText('목록 이동',{exact:true})});assert.equal(await moveHistory.count(),1);
 await moveHistory.getByRole('button',{name:'실행 취소',exact:true}).click();await h.until(d=>d.sections.find(s=>s.id===MOVE).categoryId===A);await moveHistory.getByRole('button',{name:'재실행',exact:true}).waitFor();
 const operationId=(await h.call('operations.list')).operations.find(o=>o.label==='목록 이동').id;
 await closeDialog();await h.close();p=await h.boot();history=await openHistory();moveHistory=history.locator('li').filter({has:p.getByText('목록 이동',{exact:true})});assert.match(await moveHistory.innerText(),/실행 취소됨/);
 assert.equal((await h.call('operations.list')).operations.find(o=>o.id===operationId).state,'undone');
 await moveHistory.getByRole('button',{name:'재실행',exact:true}).click();await h.until(d=>d.sections.find(s=>s.id===MOVE).categoryId===B);
 const redone=await h.snapshot();for(const old of beforeMove.tasks.filter(t=>t.sectionId===MOVE))assert.deepEqual(stableTask(redone.tasks.find(t=>t.id===old.id)),stableTask(old));
 await closeDialog();h.check('History Undo and Redo preserve list relationships and remain actionable after closing and restarting Slate');

 await area(A).click();await openTask(PARENT_ONLY);const parentBefore=await taskFrom(PARENT_ONLY);await detail().getByRole('button',{name:'상세 할 일 완료',exact:true}).click();let prompt=p.getByRole('dialog',{name:'하위 할 일도 완료할까요?',exact:true});await prompt.waitFor();
 assert.equal((await taskFrom(PARENT_ONLY)).completedAt,null);await prompt.getByRole('button',{name:'부모만 완료',exact:true}).click();await h.until(d=>!!d.tasks.find(t=>t.id===PARENT_ONLY).completedAt);
 assert.equal((await taskFrom(PARENT_ONLY)).notes,parentBefore.notes);assert(children((await taskFrom(PARENT_ONLY)).notes).every(s=>!s.completed));await closeDetail();
 await openTask(PARENT_ALL);const allBefore=await taskFrom(PARENT_ALL);await detail().getByRole('button',{name:'상세 할 일 완료',exact:true}).click();prompt=p.getByRole('dialog',{name:'하위 할 일도 완료할까요?',exact:true});await prompt.waitFor();await prompt.getByRole('button',{name:'하위 항목도 완료',exact:true}).click();const allDone=await h.until(d=>!!d.tasks.find(t=>t.id===PARENT_ALL).completedAt);const allAfter=allDone.tasks.find(t=>t.id===PARENT_ALL);
 assert.deepEqual(children(allAfter.notes),children(allBefore.notes).map(s=>({...s,completed:true})));assert.equal(allAfter.notes.slice(0,allAfter.notes.lastIndexOf(subtaskMarker)),allBefore.notes.slice(0,allBefore.notes.lastIndexOf(subtaskMarker)));await closeDetail();
 h.check('Parent completion requires an explicit scope; parent-only preserves the checklist and complete-all preserves child IDs, memo, tags and priority metadata');

 await area(B).click();const pendingBefore=(await h.call('sync.pending')).length;await installFault('lost-reply');await createQuick('Lost reply task');
 assert.equal((await h.snapshot()).tasks.filter(t=>t.title==='Lost reply task').length,1);const trace=await p.evaluate(()=>window.__workspaceFault.calls);assert.equal(trace.length,2);assert.equal(trace[0],trace[1]);assert.equal((await h.call('sync.pending')).length,pendingBefore+1);assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('slate.pendingCommand.v2'))),null);await clearFault();
 h.check('A reply lost after native commit retries the identical persisted command ID and payload, producing one task and one outbox revision');

 await area(A).click();await p.setViewportSize({width:1280,height:800});const separator=p.getByRole('separator',{name:'사이드바 너비',exact:true});const originalWidth=Number(await separator.getAttribute('aria-valuenow'));await separator.focus();await separator.press('ArrowRight');assert.equal(Number(await separator.getAttribute('aria-valuenow')),Math.min(360,originalWidth+16));await separator.press('ArrowLeft');assert.equal(Number(await separator.getAttribute('aria-valuenow')),originalWidth);
 const densityStats=await p.locator('.task-row').evaluateAll(nodes=>{const heights=nodes.map(el=>el.getBoundingClientRect().height).sort((a,b)=>a-b);return {count:nodes.length,median:heights[Math.floor(heights.length/2)],visible:nodes.filter(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}).length};});assert(densityStats.count>=35);assert(densityStats.median<=72,JSON.stringify(densityStats));assert(densityStats.visible>=7,JSON.stringify(densityStats));await h.screenshot('workspace-1280-light');
 await p.locator('.myth-identity').click();let theme=p.getByRole('dialog',{name:'테마 설정',exact:true});await theme.getByRole('button',{name:'Artemis 테마',exact:true}).click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='artemis');await theme.getByRole('button',{name:'신화 테마 색상',exact:true}).click();await theme.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('workspace-1280-dark');
 await p.setViewportSize({width:900,height:800});await row(CONFLICT).waitFor();await h.screenshot('workspace-900-dark');assert.equal(await area(A).isVisible(),true);assert.equal(await list(L1).isVisible(),true);
 const horizontalOverflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);assert.equal(horizontalOverflow,false);await p.setViewportSize({width:1280,height:800});
 h.check('A populated 43-task fixture stays compact at 1280×800 and usable at 900px, with distinct light/dark screenshots and keyboard-resizable navigation');

 await openTask(CONFLICT);await installFault('notes-conflict');const memo=detail().getByRole('textbox',{name:'메모',exact:true});await memo.fill('My unsaved draft must remain visible');await p.locator('.checklist-retry').waitFor();const concurrent=await p.evaluate(()=>window.__workspaceFault.externalNotes);
 assert.equal((await taskFrom(CONFLICT)).notes,concurrent);assert.equal(await memo.inputValue(),'My unsaved draft must remain visible');assert.match(await detail().locator('.detail-save').getAttribute('data-save-state'),/error/);await h.screenshot('notes-conflict-draft-retained');await clearFault();
 h.check('A concurrent native notes edit is preserved; stale full-note replacement fails and retains the user draft with a visible retry state');
 // Explicitly leave the failed editor, then complete an unrelated synthetic task
 // successfully so the native harness can exercise the normal save-before-close path.
 await area(B).click();await row('v2-home-task').getByRole('button',{name:'Personal task remains separate 완료',exact:true}).click();await h.until(d=>!!d.tasks.find(t=>t.id==='v2-home-task').completedAt);
 assert.equal((await taskFrom(CONFLICT)).notes,concurrent);assert.deepEqual(h.errors,[]);
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
