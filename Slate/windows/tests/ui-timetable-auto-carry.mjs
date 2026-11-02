import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.152';
const h=await nativeHarness('timetable-auto-carry');let p;
const button=()=>p.getByRole('button',{name:/이전 시간대로 오늘 배치|배치 중…/}),backlog=()=>p.getByRole('button',{name:'이전 미완료',exact:true});
const scope=name=>p.getByRole('group',{name:'시간표 표시 범위',exact:true}).getByRole('button',{name,exact:true});
const task=async id=>(await h.snapshot()).tasks.find(t=>t.id===id);
try{
 p=await h.boot();const days=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};return {today:key(0),yesterday:key(-1),older:key(-3),tomorrow:key(1)};}),stamp=new Date().toISOString();
 const base={sortKey:'001',createdAt:stamp,updatedAt:stamp,deletedAt:null},categories=[{...base,id:'carry-work',name:'업무_합성',sortKey:'~project-color-v1:blue|001'},{...base,id:'carry-personal',name:'개인_합성',sortKey:'~project-color-v1:orange|001'}];
 const seed={...base,categoryId:'carry-work',sectionId:null,notes:'Synthetic memo\n\n<!-- slate-subtasks:v1 -->\n[{"id":"child","title":"Synthetic child","completed":false}]',scheduledDate:days.yesterday,scheduledStartMinute:540,scheduledEndMinute:600,deadlineDate:days.older,ddayEnabled:true,completedAt:null};
 const tasks=[{...seed,id:'old-a',title:'Synthetic old one'},{...seed,id:'old-b',title:'Synthetic old two',scheduledDate:days.older,scheduledStartMinute:570,scheduledEndMinute:615},
  {...seed,id:'untimed',title:'Synthetic untimed',scheduledStartMinute:null,scheduledEndMinute:null},
  {...seed,id:'deadline-only',title:'Synthetic deadline only',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null},
  {...seed,id:'future',title:'Synthetic future',scheduledDate:days.tomorrow},
  {...seed,id:'today',title:'Synthetic already today',scheduledDate:days.today},
  {...seed,id:'done',title:'Synthetic completed',completedAt:stamp},
  {...seed,id:'deleted',title:'Synthetic deleted',deletedAt:stamp},
  {...seed,id:'personal',title:'Synthetic private',categoryId:'carry-personal'}];
 await h.call('mutation',{changes:[...categories.map(value=>({entity:'categories',value})),...tasks.map(value=>({entity:'tasks',value}))]});await h.close();p=await h.boot();await p.locator('[data-global-action=timetable]').click();await scope('업무').click();await backlog().click();const baseline=(await h.snapshot()).tasks;
 assert.equal(await button().locator('span').innerText(),'2');assert.equal(await p.locator('.timetable-task-chip').filter({hasText:'Synthetic private'}).count(),0);assert(await button().isEnabled());
 for(const theme of ['Zeus','Artemis']){await p.locator('.myth-identity').click();await p.getByRole('button',{name:theme+' 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await p.screenshot({path:h.run+`\\auto-carry-${theme}.png`});}
 h.check('Previous incomplete exposes the eligible count and action in both themes, respecting Work visibility');
 await p.getByLabel('시간표 날짜',{exact:true}).fill(days.tomorrow);await button().click();await h.until(data=>['old-a','old-b'].every(id=>data.tasks.find(t=>t.id===id).scheduledDate===days.today));assert.equal(await p.getByLabel('시간표 날짜',{exact:true}).inputValue(),days.today);
 for(const id of ['old-a','old-b']){const saved=await task(id),original=baseline.find(t=>t.id===id);assert.deepEqual({...saved,scheduledDate:original.scheduledDate,updatedAt:original.updatedAt},original);assert.equal(await p.locator('.timetable-task-chip').filter({hasText:original.title}).count(),0);}
 for(const id of ['untimed','deadline-only','future','today','done','deleted','personal'])assert.deepEqual(await task(id),baseline.find(t=>t.id===id));
 assert(await button().isDisabled());assert.equal((await h.snapshot()).tasks.length,baseline.length);assert.equal(await p.locator('.timetable-block').filter({hasText:'Synthetic old one'}).count(),1);assert.equal(await p.locator('.timetable-block').filter({hasText:'Synthetic old two'}).count(),1);assert.equal(await p.locator('.timetable-block').filter({hasText:'Synthetic already today'}).count(),1);
 const widths=await p.locator('.timetable-block:not(.google-block)').evaluateAll(nodes=>nodes.map(el=>el.style.width));assert(widths.some(width=>width.includes('16.666')||width.includes('25%')));await p.getByRole('status').filter({hasText:'2개를 오늘의 이전 시간대에 배치했습니다.'}).waitFor();
 h.check('One click moves both past placements to today at exact previous times, preserves all metadata, and retains overlaps and existing today plans');
 await p.keyboard.press('Control+z');await h.until(data=>['old-a','old-b'].every(id=>data.tasks.find(t=>t.id===id).scheduledDate===baseline.find(t=>t.id===id).scheduledDate));assert.equal(await button().locator('span').innerText(),'2');await p.keyboard.press('Control+Shift+z');await h.until(data=>['old-a','old-b'].every(id=>data.tasks.find(t=>t.id===id).scheduledDate===days.today));await p.keyboard.press('Control+z');await h.until(data=>data.tasks.find(t=>t.id==='old-a').scheduledDate===days.yesterday);
 h.check('The whole batch can be undone and redone as one operation');
 const beforeFailure=(await h.snapshot()).tasks;await p.evaluate(()=>{window.__SLATE_TEST_BRIDGE__=async(method,args)=>{if(method==='mutation')throw Error('Synthetic carry failure');return window.testBridge(method,args);};});await button().click();await p.getByRole('alert').filter({hasText:'Synthetic carry failure'}).waitFor();assert.deepEqual((await h.snapshot()).tasks,beforeFailure);assert(await button().isEnabled());
 await p.evaluate(()=>{window.carryWrites=0;window.__SLATE_TEST_BRIDGE__=async(method,args)=>{if(method==='mutation'){window.carryWrites++;await new Promise(resolve=>{window.releaseCarry=resolve;});}return window.testBridge(method,args);};});await button().click();await p.waitForFunction(()=>typeof window.releaseCarry==='function');assert(await button().isDisabled());assert(await scope('업무 외').isDisabled());await button().evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));assert.equal(await p.evaluate(()=>window.carryWrites),1);await p.evaluate(()=>window.releaseCarry());await h.until(data=>data.tasks.find(t=>t.id==='old-a').scheduledDate===days.today);assert.equal(await p.evaluate(()=>window.carryWrites),1);await p.evaluate(()=>{delete window.__SLATE_TEST_BRIDGE__;});
 h.check('Failed writes leave the full batch unchanged for retry; repeated clicks while saving create one mutation');
 await scope('전체').click();assert.equal(await button().locator('span').innerText(),'1');await button().click();await h.until(data=>data.tasks.find(t=>t.id==='personal').scheduledDate===days.today);assert.equal((await task('personal')).scheduledStartMinute,540);assert.equal((await task('personal')).scheduledEndMinute,600);assert(await button().isDisabled());
 h.check('Hidden Personal work stays untouched until All is chosen; no eligible placements leaves the button disabled');
 const durable=(await h.snapshot()).tasks;assert.deepEqual(h.errors,[]);await h.close();p=await h.boot();await p.locator('[data-global-action=timetable]').click();await backlog().click();assert(await button().isDisabled());assert.deepEqual((await h.snapshot()).tasks,durable);assert.deepEqual(h.errors,[]);await h.close();
 h.check('Placement dates, original times and task identities survive restart');await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}try{await p?.evaluate(()=>{window.releaseCarry?.();delete window.__SLATE_TEST_BRIDGE__;});}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
