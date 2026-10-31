import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
import catalog from '../src/locales/ui.json' with {type:'json'};
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release-v0.6.56';
const h=await nativeHarness('language-artemis');
const label=(key,index)=>catalog[key]?.[index]??key;
try{
 let p=await h.boot();
 const today=await p.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const stamp=new Date().toISOString(),category={id:'user-category',name:'오늘 今日 今天 Settings',color:'#123456',sortKey:'001',createdAt:stamp,updatedAt:stamp,deletedAt:null};
 const buckets=new Map();for(let i=0;buckets.size<8;i++){const id=`section-${i}`,hash=[...`section:${id}`].reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);buckets.set(hash%8,id);}
 const sections=[...buckets.values()].map((id,i)=>({id,name:`Group ${i+1}`,categoryId:category.id,sortKey:String(i).padStart(3,'0'),createdAt:stamp,updatedAt:stamp,deletedAt:null}));
 const tasks=sections.flatMap((section,i)=>[true,false].map(placed=>({id:`${section.id}-${placed?'placed':'unplaced'}`,title:`${placed?'Block':'今日 오늘 今天 Settings'} ${i+1}`,categoryId:category.id,sectionId:section.id,notes:'설정 設定 设置 <strong> keep $1',sortKey:`${i}-${placed}`,createdAt:stamp,updatedAt:stamp,deletedAt:null,completedAt:null,scheduledDate:today,deadlineDate:today,ddayEnabled:false,scheduledStartMinute:placed?480+i*30:null,scheduledEndMinute:placed?510+i*30:null})));
 await h.call('mutation',{changes:[{entity:'categories',value:category},...sections.map(value=>({entity:'sections',value})),...tasks.map(value=>({entity:'tasks',value}))]});await h.close();p=await h.boot();
 const original=await h.snapshot();
 await p.locator('.sidebar-settings').click();const geometry=await p.locator('.settings-dialog').boundingBox();
 for(const [id,index] of [['en',0],['ja',1],['zh-CN',2]]){
  await p.locator('#ui-language').selectOption(id);await p.waitForFunction(id=>document.documentElement.lang===id,id);
  assert.equal(await p.locator('.settings-dialog h2').innerText(),label('설정',index));
  const tabs=p.getByRole('tab');assert.deepEqual(await tabs.allTextContents(),['일반','캘린더','동기화','단축키'].map(key=>label(key,index)));
  for(const tabIndex of [1,2,3,0]){await tabs.nth(tabIndex).click();const current=await p.locator('.settings-dialog').boundingBox();for(const key of ['x','y','width','height'])assert.ok(Math.abs(current[key]-geometry[key])<1,`${id}: fixed ${key}`);
   if(tabIndex===1){assert.ok((await p.locator('.settings-tab-content').innerText()).includes(label('비공개 iCal 주소',index)));}
   if(tabIndex===3){assert.ok((await p.locator('.shortcut-list').innerText()).includes('Ctrl'));}
  }
  await h.screenshot(`settings-${id}`);
  await p.locator('.settings-dialog .dialog-heading button').click();
  assert.ok((await p.locator('.sidebar .categories').innerText()).includes(category.name));
  await p.locator('.sidebar nav').first().locator('button').filter({hasText:label('캘린더',index)}).click();
  assert.equal(await p.locator('.weekday').first().innerText(),id==='en'?'Mon':id==='ja'?'月':'周一');
  await p.locator('.sidebar nav').first().locator('button').filter({hasText:label('Time Table',index)}).click();
  await p.locator('.timetable-task-chip').first().waitFor();assert.equal(await p.locator('.timetable-task-chip').count(),8);
  assert.ok((await p.locator('.timetable-task-chip').first().innerText()).includes('今日 오늘 今天 Settings'));
  await p.locator('.timetable-task-chip').first().click({button:'right'});await p.locator('.detail-panel').waitFor();
  assert.equal(await p.locator('.detail-top span').innerText(),label('할 일 자세히',index));const editedTitle=await p.locator('.detail-title textarea').inputValue();assert.ok(tasks.some(task=>task.title===editedTitle));
  assert.ok((await p.locator('.detail-fields').innerText()).includes(category.name));await p.locator('.detail-top button').click();
  const data=await h.snapshot();for(const key of ['tasks','categories','sections'])assert.deepEqual(data[key],original[key],`${id}: authored ${key} unchanged`);
  h.check(`${id}: translated settings, navigation, weekdays and task properties; fixed dialog; authored data preserved`);
  await p.locator('.sidebar-settings').click();
 }
 await p.locator('#ui-language').selectOption('en');await p.locator('.settings-dialog .dialog-heading button').click();await p.locator('.myth-identity').click();await p.locator('.theme-option').filter({hasText:'Artemis'}).click();await p.locator('.settings-dialog .dialog-heading button').click();
 await p.waitForFunction(()=>document.documentElement.dataset.theme==='artemis');await p.waitForTimeout(350);
 const colors=await p.evaluate(()=>{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=canvas.height=1;
  const rgb=value=>{ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3);};
  const lum=value=>rgb(value).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  return [...document.querySelectorAll('.timetable-block:not(.google-block)')].map(block=>{const css=getComputedStyle(block),title=block.querySelector('strong'),time=block.querySelector('strong+span');return {border:css.borderLeftColor,borderWidth:css.borderLeftWidth,background:css.backgroundColor,textColor:getComputedStyle(title).color,text:contrast(getComputedStyle(title).color,css.backgroundColor),time:time?contrast(getComputedStyle(time).color,css.backgroundColor):9,edge:contrast(css.borderLeftColor,css.backgroundColor)};});
 });
 assert.equal(colors.length,8);assert.equal(new Set(colors.map(c=>c.border)).size,8);for(const c of colors){assert.ok(parseFloat(c.borderWidth)>=4.5,'strong ownership stripe');assert.ok(c.text>=4.5,`title ${JSON.stringify(c)}`);assert.ok(c.time>=4.5,`time ${JSON.stringify(c)}`);assert.ok(c.edge>=3,`stripe ${JSON.stringify(c)}`);}
 const chips=await p.locator('.timetable-task-chip').evaluateAll(items=>items.map(e=>getComputedStyle(e).borderLeftColor));assert.deepEqual(new Set(chips),new Set(colors.map(c=>c.border)));
 await p.locator('.timetable-scroll').evaluate(e=>e.scrollTop=450*2);await h.screenshot('artemis-english');h.check('Artemis has eight distinct shared block/list ownership colors with readable text and clear stripes');
 await p.locator('.sidebar-settings').click();await p.locator('#ui-language').selectOption('zh-CN');await p.locator('.settings-dialog .dialog-heading button').click();
 await p.locator('.sidebar .categories button').filter({hasText:category.name}).click();await p.keyboard.press('Control+n');await p.locator('.draft-row input').fill('Keyboard check @today');await p.keyboard.press('Control+Enter');
 await h.until(d=>d.tasks.some(t=>t.title==='Keyboard check'));await p.locator('.draft-row input').waitFor({state:'hidden'});
 const created=(await h.snapshot()).tasks.find(t=>t.title==='Keyboard check');assert.equal(created.scheduledDate,today);
 const row=p.locator(`[data-task-id="${created.id}"]`);await row.click();await p.keyboard.press('Control+k');await h.until(d=>!!d.tasks.find(t=>t.id===created.id).completedAt);await p.keyboard.press('Control+z');await h.until(d=>!d.tasks.find(t=>t.id===created.id).completedAt);
 await row.click();await p.keyboard.press('Delete');await h.until(d=>!!d.tasks.find(t=>t.id===created.id).deletedAt);await p.keyboard.press('Control+z');await h.until(d=>!d.tasks.find(t=>t.id===created.id).deletedAt);h.check('Chinese UI retains Ctrl N, English date tokens, Ctrl K, Delete and Ctrl Z task operations');
 await p.locator('.sidebar-settings').click();await p.locator('#ui-language').selectOption('en');await p.locator('.settings-dialog .dialog-heading button').click();
 await h.close();p=await h.boot();await p.waitForFunction(()=>document.documentElement.lang==='en');assert.equal(await h.call('settings.get',{key:'ui.language'}),'en');assert.equal(await p.locator('.page-header h1').innerText(),'Today');h.check('English preference survives close and restart');
 await p.locator('.sidebar-settings').click();await p.locator('#ui-language').selectOption('ko');await p.locator('.settings-dialog .dialog-heading button').click();assert.equal(await p.locator('.page-header h1').innerText(),'오늘');await h.close();assert.deepEqual(h.errors,[]);await h.report();
}catch(error){try{await h.screenshot('failure');await h.close();}catch{}await h.report(error);throw error;}
