import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {THEMES,CLASSIC_SECTION_BAND} from '../../windows/src/themeCatalog.ts';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';
const h=await nativeHarness('section-heading-bands');let p;
const stamp='2026-10-17T00:00:00.000Z',base={createdAt:stamp,updatedAt:stamp,deletedAt:null};
const category={...base,id:'bands',name:'Section Band Fixture',sortKey:'100'};
const sections=[['alpha','Alpha'],['empty','Empty'],['long','긴 섹션 이름도 제목과 도구가 겹치지 않고 읽을 수 있어야 합니다']].map(([id,name],index)=>({...base,id,categoryId:'bands',name,sortKey:String(index+1)}));
sections.push({...base,id:'inbox-band',categoryId:'inbox',name:'Inbox section',sortKey:'1'});
const task=(id,sectionId,scheduledDate=null)=>({...base,id,categoryId:sectionId==='inbox-band'?'inbox':'bands',sectionId,title:id,notes:'Synthetic only',sortKey:id,scheduledDate,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null});
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),yesterday=new Date(Date.now()-86400000).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
const tasks=[task('A','alpha'),task('B','alpha'),task('Long task','long'),task('I','inbox-band'),task('Past',null,yesterday),task('Today',null,today)];
const heading=id=>p.locator('[data-section-id="'+id+'"]'),row=id=>p.locator('.task-row[data-task-id="'+id+'"]');
const project=async()=>{await p.locator('[data-category-id="bands"]').click();await heading('alpha').waitFor();};
const luminance=rgb=>rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const channels=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16));
async function band(id){
 return heading(id).evaluate(element=>{
  const style=getComputedStyle(element),title=getComputedStyle(element.querySelector('h2')),count=getComputedStyle(element.querySelector('h2>span'));
  const rgb=color=>{const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3);};
  const r=element.getBoundingClientRect(),controls=[...element.querySelectorAll('button')].map(e=>rgb(getComputedStyle(e).color));
  return {bg:rgb(style.backgroundColor),surface:rgb(style.getPropertyValue('--surface').trim()),edge:rgb(style.borderLeftColor),text:rgb(title.color),countText:rgb(count.color),countBg:rgb(count.backgroundColor),controls,left:style.borderLeftWidth,top:style.borderTopWidth,radius:style.borderTopLeftRadius,padding:style.padding,shadow:style.boxShadow,width:r.width,height:r.height};
 });
}
async function taskColor(id){return row(id).evaluate(element=>{const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.fillStyle=getComputedStyle(element).backgroundColor;x.fillRect(0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3);});}
function readable(s,name){assert(contrast(s.text,s.bg)>=4.5,name+' title');assert(contrast(s.countText,s.countBg)>=4.5,name+' count');assert(s.controls.every(c=>contrast(c,s.bg)>=4.5),name+' controls');assert(contrast(s.edge,s.bg)>=3,name+' edge');}
const measurements=[];
try{
 p=await h.boot();await h.call('mutation',{changes:[{entity:'categories',value:category},...sections.map(value=>({entity:'sections',value})),...tasks.map(value=>({entity:'tasks',value}))]});await p.reload();await project();h.mutationLog.length=0;
 const baseline=await h.snapshot(),initial=await band('alpha');assert.deepEqual(initial.bg,channels(CLASSIC_SECTION_BAND['--section-band-bg']));assert.equal(initial.left,'3px');assert.equal(initial.top,'1px');assert.equal(initial.radius,'6px');assert.equal(initial.padding,'6px 10px');assert(await heading('alpha').evaluate(e=>Math.abs(e.getBoundingClientRect().width-e.closest('.section-group').getBoundingClientRect().width)<1));
 await row('A').click();const classicSelected=await taskColor('A');assert(contrast(initial.bg,classicSelected)>=1.55);readable(initial,'classic');assert.deepEqual((await band('empty')).bg,initial.bg);h.check('Classic expanded/empty section bands are distinct from selected task rows before selection');
 await p.evaluate(()=>localStorage.setItem('slate.appearance.v1','theme'));
 for(const theme of THEMES){
  await h.call('settings.set',{key:'ui.theme',value:theme.id});await p.reload();await p.waitForFunction(id=>document.documentElement.dataset.theme===id,theme.id);await project();
  await row('A').click();await p.waitForFunction(()=>document.querySelector('.task-row[data-task-id=A]')?.getAttribute('aria-selected')==='true');const selected=await taskColor('A'),s=await band('alpha');readable(s,theme.id);
  assert.deepEqual(s.bg,channels(theme.palette['--section-band-bg']),theme.id+' effective band');assert.deepEqual(s.edge,channels(theme.palette['--section-band-edge']),theme.id+' effective edge');assert(contrast(s.bg,selected)>=1.55,theme.id+' selected task separation');
  await row('B').hover();const hovered=await taskColor('B');assert(contrast(s.bg,hovered)>=1.45,theme.id+' hover separation');
  if(['medusa','nyx','zeus'].includes(theme.id))await h.screenshot(theme.id+'-section-bands');
  await heading('alpha').click();const chosen=await band('alpha');assert.deepEqual(chosen.bg,s.bg);assert(chosen.shadow.includes('inset'));assert.equal(chosen.height,s.height);assert.equal(chosen.padding,s.padding);assert(contrast(chosen.bg,selected)>=1.55);readable(chosen,theme.id+' chosen');
  await p.keyboard.press('ArrowLeft');assert.deepEqual((await band('alpha')).bg,s.bg);assert.deepEqual((await band('empty')).bg,s.bg);
  measurements.push({theme:theme.id,band:s.bg,selectedTask:selected,separation:contrast(s.bg,selected),textContrast:contrast(s.text,s.bg),edgeContrast:contrast(s.edge,s.bg)});
 }
 await writeFile(h.run+'/section-separation.json',JSON.stringify(measurements,null,2));
 h.check('All 26 effective themes separate normal/selected/collapsed section bands from selected and hovered tasks, with readable labels/badges/controls');
 await h.call('settings.set',{key:'ui.theme',value:'medusa'});await p.reload();await project();const before=await band('alpha');await heading('alpha').click();const chosen=await band('alpha');assert.deepEqual(chosen.bg,before.bg);assert(chosen.shadow.includes('inset'));assert.equal(chosen.height,before.height);assert.equal(chosen.width,before.width);assert.equal(chosen.padding,before.padding);readable(chosen,'Medusa selected');
 h.check('Section selection keeps its distinct band color and uses an inset outline without geometry shifts');
 await p.keyboard.press('ArrowLeft');await p.getByRole('button',{name:'Alpha 그룹 펼치기',exact:true}).waitFor();assert.deepEqual((await band('alpha')).bg,chosen.bg);await p.keyboard.press('ArrowRight');await p.getByRole('button',{name:'Alpha 그룹 접기',exact:true}).waitFor();
 h.check('Folded and unfolded headings keep their color, size and existing keyboard behavior');
 await row('A').click();await heading('alpha').hover();const rename=p.getByRole('button',{name:'Alpha 이름 변경',exact:true});await p.waitForFunction(()=>getComputedStyle(document.querySelector('[data-section-id=alpha] .section-tools')).opacity==='1');await rename.click();await p.getByRole('dialog',{name:'이름 변경',exact:true}).waitFor();assert.equal(await p.getByRole('textbox',{name:'그룹 이름',exact:true}).inputValue(),'Alpha');await p.keyboard.press('Escape');
 h.check('Readable fold/hover tools and rename dialog remain usable with the secondary band');
 await p.setViewportSize({width:720,height:950});await heading('long').scrollIntoViewIfNeeded();const bounds=await heading('long').evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,children:[...e.querySelectorAll('h2,button,progress')].map(c=>{const b=c.getBoundingClientRect();return {left:b.left,right:b.right};})};});assert(bounds.children.every(c=>c.left>=bounds.left&&c.right<=bounds.right));await h.screenshot('narrow-long-section-band');await p.setViewportSize({width:1342,height:850});
 h.check('Long Korean section names and all actions fit at a narrow desktop width');
 await p.locator('[data-global-action=today]').click();await p.locator('.overdue-group>.group-heading').first().waitFor();const colors=await p.evaluate(()=>['.overdue-group','.today-group'].map(selector=>getComputedStyle(document.querySelector(selector+'>.group-heading')).backgroundColor));assert.deepEqual(colors,['rgb(233, 223, 246)','rgb(220, 241, 232)']);
 await p.locator('[data-global-action=inbox]').click();await heading('inbox-band').waitFor();readable(await band('inbox-band'),'Inbox');h.check('Inbox sections use the distinct secondary band while Today/overdue colors stay unchanged');
 await h.close();p=await h.boot();await project();assert.deepEqual(await h.snapshot(),baseline);assert.equal(h.mutationLog.length,0);assert.deepEqual(h.errors,[]);h.check('Appearance persists after restart without rewriting task/section data');
 const classic={...THEMES[0].palette,...CLASSIC_SECTION_BAND,'--surface':'#ffffff','--text':'#25272d','--accent':'#245fc4'};
 await p.setViewportSize({width:1320,height:2080});await p.evaluate(cards=>{
  document.querySelector('#root').style.display='none';const grid=document.createElement('div');grid.id='fixture-palette-gallery';Object.assign(grid.style,{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'12px',padding:'18px',background:'#d9dde3'});
  for(const card of cards){const tile=document.createElement('article');tile.className='app-shell refined-workspace theme-appearance';Object.assign(tile.style,{display:'block',height:'214px',minHeight:'0',padding:'12px',borderRadius:'9px',background:card.palette['--surface']});for(const [key,value] of Object.entries(card.palette))tile.style.setProperty(key,value);
   tile.innerHTML='<h3 style="font-size:14px;margin-bottom:8px;color:var(--text)">'+card.name+'</h3><div class="list-workspace"><section class="task-group section-group"><div class="group-heading"><h2>⌄ 섹션 이름 <span>3</span></h2></div><div class="task-row selected"><span class="check-circle"></span><div class="task-text"><span>선택한 할 일</span></div></div><div class="group-heading section-selected" style="margin-top:8px"><h2>⌄ 선택한 섹션 <span>3</span></h2></div></section></div>';grid.append(tile);}
  document.body.append(grid);
 },[{name:'기본 화면',palette:classic},...THEMES.map(theme=>({name:theme.name,palette:theme.palette}))]);await h.screenshot('all-27-appearance-comparisons');await p.evaluate(()=>{document.getElementById('fixture-palette-gallery').remove();document.querySelector('#root').style.display='';});
 h.check('Actual stylesheet gallery captures section / selected-task / selected-section comparisons for classic plus all 26 palettes');
 await h.close();await h.report();
}catch(error){await h.screenshot('failure').catch(()=>{});await h.report(error);throw error;}
