import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('deadline-badge');
try{
 let p=await h.boot();const dates=await p.evaluate(()=>[-2,-1,0,1,7,8].map(n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}));
 const now=new Date().toISOString();const tasks=[...dates,null].map((deadlineDate,i)=>({id:`deadline-${i}`,categoryId:'inbox',sectionId:null,title:`마감 확인 ${i}`,notes:'',sortKey:String(i+1).padStart(30,'0'),createdAt:now,updatedAt:now,deletedAt:null,completedAt:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate,ddayEnabled:false}));
 await h.call('mutation',{changes:tasks.map(value=>({entity:'tasks',value}))});await h.close();p=await h.boot();await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 const expected=[dates[0],'어제','오늘','내일','7일 후',dates[5]];
 for(let i=0;i<6;i++){const badge=p.locator(`[data-task-id="deadline-${i}"] .deadline-badge`);assert.equal(await badge.innerText(),expected[i]);assert.equal(await badge.getAttribute('datetime'),dates[i]);assert.equal((await badge.getAttribute('class')).includes('overdue'),i<2);h.check(`${expected[i]} label and overdue state`);}
 assert.equal(await p.locator('[data-task-id="deadline-6"] .deadline-badge').count(),0);assert.equal(await p.locator('.detail-panel').count(),0);h.check('Ordinary tasks show deadlines without opening details; undated tasks have no badge');
 await h.screenshot('deadlines');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
