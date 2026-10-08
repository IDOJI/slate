import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release-v0.6.55';
const h=await nativeHarness('theme-refresh');
const names=['Zeus','Hera','Poseidon','Athena','Apollo','Artemis','Aphrodite','Ares','Hephaestus','Demeter','Hermes','Dionysus','Heracles','Theseus','Orpheus','Hestia','Hades','Persephone','Psyche','Medusa','Prometheus','Nike','Nyx','Moirai','Eros','Achilles'];
try{
 let page=await h.boot();
 const today=await page.evaluate(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;});
 const stamp=new Date().toISOString(),base={categoryId:'inbox',notes:'',createdAt:stamp,updatedAt:stamp,deletedAt:null,completedAt:null,scheduledDate:today,deadlineDate:null,ddayEnabled:false};
 const sections=[{id:'section-a',name:'연구',categoryId:'inbox',sortKey:'001',createdAt:stamp,updatedAt:stamp,deletedAt:null},{id:'section-b',name:'개인',categoryId:'inbox',sortKey:'002',createdAt:stamp,updatedAt:stamp,deletedAt:null}];
 const tasks=[{...base,id:'theme-task-a',sectionId:'section-a',title:'발표 자료 정리',sortKey:'001',scheduledStartMinute:540,scheduledEndMinute:570},{...base,id:'theme-task-b',sectionId:'section-b',title:'산책하기',sortKey:'002',scheduledStartMinute:null,scheduledEndMinute:null}];
 await h.call('mutation',{changes:[...sections.map(value=>({entity:'sections',value})),...tasks.map(value=>({entity:'tasks',value}))]});await h.close();page=await h.boot();
 await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();await page.getByRole('button',{name:'테마 설정',exact:true}).click();assert.equal(await page.locator('.theme-option').count(),26);
 const canvases=new Set(),sidebars=new Set(),groupColors=new Set();
 for(const name of names){const button=page.getByRole('button',{name:`${name} 테마`,exact:true});await button.click();await page.waitForFunction(label=>document.querySelector(`[aria-label="${label} 테마"]`).getAttribute('aria-pressed')==='true',name);
 const result=await page.evaluate(()=>{const css=getComputedStyle(document.documentElement),hex=css.getPropertyValue('--surface').trim(),color=getComputedStyle(document.querySelector('.timetable-now')).backgroundColor;const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const a=lum(rgb(hex)),b=lum(color.match(/\d+/g).slice(0,3).map(Number));return {contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),canvas:css.getPropertyValue('--canvas').trim().toLowerCase(),sidebar:css.getPropertyValue('--sidebar').trim(),group:getComputedStyle(document.querySelector('.timetable-task-chip')).borderLeftColor};});
 assert(result.contrast>=3,`${name} current time contrast`);canvases.add(result.canvas);sidebars.add(result.sidebar);groupColors.add(result.group);
 assert.equal(await page.locator('.myth-identity').getAttribute('aria-label'),'테마 설정');assert.equal(await page.locator('.myth-identity svg').count(),1);h.check(`${name} applies with myth identity and visible current time line`);
 if(['Zeus','Hera','Apollo','Hephaestus','Achilles'].includes(name)){await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot(`myth-${await page.evaluate(()=>document.documentElement.dataset.theme)}`);await page.getByRole('button',{name:'테마 설정',exact:true}).click();}
 }
 assert.equal(canvases.size,26);assert.equal(sidebars.size,26);assert.ok(groupColors.size>=20,'Section stripes must adapt to the active theme');h.check('All 26 canvases and sidebars are distinct; timetable section stripes follow theme colors');
 await page.getByRole('button',{name:'Achilles 테마',exact:true}).click();await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('achilles');await h.close();page=await h.boot();assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'achilles');h.check('New Achilles theme persists across restart');
 await page.getByRole('button',{name:'테마 설정',exact:true}).click();await page.getByRole('button',{name:'Nyx 테마',exact:true}).click();await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('nyx');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
