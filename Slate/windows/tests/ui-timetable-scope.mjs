import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.162';
const h=await nativeHarness('timetable-scope');let p;
const filter=()=>p.getByRole('group',{name:'시간표 표시 범위',exact:true});
const choose=name=>filter().getByRole('button',{name,exact:true}).click();
const selected=async name=>assert.equal(await filter().getByRole('button',{name,exact:true}).getAttribute('aria-pressed'),'true');
const screen=()=>p.locator('.time-table');
const expectHidden=async titles=>{for(const title of titles)assert.equal(await screen().locator('.timetable-block strong,.timetable-task-chip strong,.timetable-all-day button').filter({hasText:title}).count(),0,title);};
try{
 p=await h.boot();const {today,yesterday}=await p.evaluate(()=>{const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};return {today:key(0),yesterday:key(-1)};}),stamp=new Date().toISOString();
 const base={sortKey:'001',createdAt:stamp,updatedAt:stamp,deletedAt:null};
 const categories=[['scope-work','업무_합성','blue'],['scope-personal','개인_합성','orange'],['scope-other','PhD','indigo']].map(([id,name,color])=>({...base,id,name,sortKey:`~project-auto-color-v1:${color}|001`}));
 const template={...base,sectionId:null,notes:'Synthetic notes',scheduledDate:today,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null};
 const tasks=[
  {...template,id:'work-placed',categoryId:'scope-work',title:'Work placed synthetic',scheduledStartMinute:540,scheduledEndMinute:570},
  {...template,id:'work-unplaced',categoryId:'scope-work',title:'Work unplaced synthetic'},
  {...template,id:'work-carry',categoryId:'scope-work',title:'Work overdue synthetic',scheduledDate:yesterday},
  {...template,id:'personal-placed',categoryId:'scope-personal',title:'Private placed synthetic',scheduledStartMinute:600,scheduledEndMinute:630},
  {...template,id:'personal-unplaced',categoryId:'scope-personal',title:'Private unplaced synthetic'},
  {...template,id:'personal-carry',categoryId:'scope-personal',title:'Private overdue synthetic',scheduledDate:yesterday},
  {...template,id:'other-placed',categoryId:'scope-other',title:'Other placed synthetic',scheduledStartMinute:660,scheduledEndMinute:690},
  {...template,id:'inbox-placed',categoryId:'inbox',title:'Inbox placed synthetic',scheduledStartMinute:720,scheduledEndMinute:750}
 ];
 await h.call('mutation',{changes:[...categories.map(value=>({entity:'categories',value})),...tasks.map(value=>({entity:'tasks',value}))]});await h.close();p=await h.boot();
 const baseline=await h.snapshot(),pending=(await h.call('metadata')).pendingCount;await p.evaluate(day=>{
  const t=minute=>{const d=new Date(day+'T00:00:00');d.setMinutes(minute);return d.toISOString();};
  const items=[{id:'scope-google',summary:'Private Google synthetic',start:{dateTime:t(540)},end:{dateTime:t(570)}},{id:'scope-google-allday',summary:'Private Google all day synthetic',start:{date:day},end:{date:new Date(new Date(day+'T12:00:00').getTime()+86400000).toISOString().slice(0,10)}}];
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{if(method==='google.status')return {configured:true,connected:true,connecting:false,lastError:'',mode:'oauth'};if(method==='google.calendars')return {items:[{id:'scope-calendar',summary:'Private calendar synthetic',primary:true,accessRole:'owner'}]};if(method==='google.events')return {items};if(method.startsWith('google.'))return {};return window.testBridge(method,args);};
 },today);
 await p.locator('[data-global-action=timetable]').click();await p.getByRole('button',{name:'시간표 다음 날짜',exact:true}).click();await p.getByRole('button',{name:'시간표 이전 날짜',exact:true}).click();
 await p.getByText('Private Google synthetic',{exact:true}).waitFor();await p.locator('.timetable-all-day button').filter({hasText:'Private Google all day synthetic'}).waitFor();await selected('전체');
 for(const title of ['Work placed synthetic','Private placed synthetic','Other placed synthetic','Inbox placed synthetic','Work unplaced synthetic','Private unplaced synthetic'])assert.equal(await screen().getByText(title,{exact:true}).count(),1,title);
 h.check('All shows work, personal, unclassified and both timed/all-day Google events');
 await p.locator('.timetable-block').filter({hasText:'Private placed synthetic'}).click({button:'right'});await p.getByRole('textbox',{name:'할 일 제목 수정',exact:true}).waitFor();await choose('업무');await selected('업무');
 assert.equal(await p.locator('.detail-panel').count(),0);await expectHidden(['Private placed synthetic','Private unplaced synthetic','Other placed synthetic','Inbox placed synthetic']);
 assert.equal(await screen().getByText('Work placed synthetic',{exact:true}).count(),1);assert.equal(await screen().getByText('Work unplaced synthetic',{exact:true}).count(),1);assert.equal(await p.locator('.google-calendar-toolbar').count(),1);assert.equal(await screen().getByText('Private Google synthetic',{exact:true}).count(),1);assert.equal(await screen().locator('.timetable-all-day button').filter({hasText:'Private Google all day synthetic'}).count(),1);
 await p.getByRole('button',{name:'이전 미완료',exact:true}).click();assert.equal(await screen().getByText('Work overdue synthetic',{exact:true}).count(),1);await expectHidden(['Private overdue synthetic']);
 assert.deepEqual(await h.snapshot(),baseline);assert.equal((await h.call('metadata')).pendingCount,pending);
 h.check('Work hides other tasks while retaining timed/all-day Google events and controls without writing tasks');
 await choose('업무 외');await selected('업무 외');assert.equal(await screen().getByText('Private overdue synthetic',{exact:true}).count(),1);await expectHidden(['Work overdue synthetic']);await p.getByRole('button',{name:'오늘 미배치',exact:true}).click();assert.equal(await screen().getByText('Private placed synthetic',{exact:true}).count(),1);assert.equal(await screen().getByText('Private unplaced synthetic',{exact:true}).count(),1);await expectHidden(['Work placed synthetic','Work unplaced synthetic']);assert.equal(await screen().getByText('Other placed synthetic',{exact:true}).count(),1);assert.equal(await screen().getByText('Inbox placed synthetic',{exact:true}).count(),1);
 assert.equal(await screen().getByText('Private Google synthetic',{exact:true}).count(),1);assert.equal(await screen().locator('.timetable-all-day button').filter({hasText:'Private Google all day synthetic'}).count(),1);assert.equal(await p.locator('.google-calendar-toolbar').count(),1);h.check('Non-work retains timed/all-day Google events alongside personal, other projects and Inbox');
 await p.locator('[data-global-action=inbox]').click();await p.locator('[data-global-action=timetable]').click();await selected('업무 외');await expectHidden(['Work placed synthetic']);await h.close();p=await h.boot();await p.locator('[data-global-action=timetable]').click();await selected('업무 외');await expectHidden(['Work placed synthetic']);assert.equal(await screen().getByText('Other placed synthetic',{exact:true}).count(),1);assert.equal(await screen().getByText('Private placed synthetic',{exact:true}).count(),1);
 h.check('Chosen view survives leaving the timetable and native restart, keeping other task titles hidden');
 await p.evaluate(()=>{window.scopeSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='slate.timetable.scope.v1')throw Error('Synthetic storage error');return window.scopeSetItem.call(this,key,value);};});await choose('업무');await selected('업무');await p.getByRole('alert').filter({hasText:'다음 실행에는 전체가 표시됩니다'}).waitFor();await expectHidden(['Private placed synthetic']);await p.evaluate(()=>{Storage.prototype.setItem=window.scopeSetItem;});await choose('전체');await selected('전체');assert.equal(await screen().getByText('Private placed synthetic',{exact:true}).count(),1);
 h.check('Storage errors are visible and the selected filter still hides tasks; All restores everything');
 await choose('업무');await p.screenshot({path:h.run+'\\work-scope.png'});await p.locator('[data-global-action=inbox]').click();await p.locator('[data-global-action=timetable]').click();await selected('업무');assert.deepEqual(await h.snapshot(),baseline);assert.deepEqual(h.errors,[]);
 const nowControl=await p.locator('.timetable-jump-now').evaluate(el=>{const r=el.getBoundingClientRect();return {right:r.right,bottom:r.bottom,width:window.innerWidth,height:window.innerHeight};});assert(nowControl.right<=nowControl.width&&nowControl.bottom<=nowControl.height,JSON.stringify(nowControl));
 h.check('Work filter persists across navigation while underlying task fields and current-time control remain available');
 const source=screen().locator('.timetable-task-chip').filter({hasText:'Work unplaced synthetic'}),slot=p.getByRole('button',{name:'08:00에 새 할 일',exact:true});await slot.scrollIntoViewIfNeeded();await source.dragTo(slot,{sourcePosition:{x:30,y:20},targetPosition:{x:20,y:3}});await h.until(data=>data.tasks.find(t=>t.id==='work-unplaced').scheduledStartMinute===480);assert.equal(await screen().getByText('Work placed synthetic',{exact:true}).count(),1);await expectHidden(['Private placed synthetic','Private unplaced synthetic']);
 h.check('Visible work tasks remain draggable and savable while private tasks stay hidden');await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}try{await p?.evaluate(()=>{if(window.scopeSetItem)Storage.prototype.setItem=window.scopeSetItem;delete window.__SLATE_TEST_BRIDGE__;});}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
