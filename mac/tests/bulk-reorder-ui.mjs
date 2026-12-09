import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';
const h=await nativeHarness('bulk-reorder');let p;
const stamp='2026-10-17T00:00:00.000Z',base={createdAt:stamp,updatedAt:stamp,deletedAt:null},key=n=>String(n).padStart(30,'0');
const category={...base,id:'bulk-category',name:'Bulk Reorder Fixture',sortKey:key(100)};
const sections=['main','second'].map((id,index)=>({...base,id:'bulk-'+id,categoryId:category.id,name:id==='main'?'Main':'Second',sortKey:key((index+1)*100)}));
const task=(id,index,section='main',completedAt=null)=>({...base,id,categoryId:category.id,sectionId:'bulk-'+section,title:id,notes:'Synthetic preserved notes',sortKey:key(index*100),scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt});
const tasks=[...'ABCDE'].map((id,index)=>task(id,index+1)).concat([task('Done',6,'main',stamp),...['X','Y','Z'].map((id,index)=>task(id,index+1,'second'))]);
const row=id=>p.locator('.task-row[data-task-id="'+id+'"]');
const main=()=>p.locator('.section-group').filter({has:p.locator('[data-section-id="bulk-main"]')}).locator('.task-row');
const order=()=>main().evaluateAll(rows=>rows.map(row=>row.dataset.taskId));
async function waitOrder(ids){await p.waitForFunction(ids=>{const group=document.querySelector('[data-section-id="bulk-main"]')?.closest('.section-group');return JSON.stringify([...group?.querySelectorAll('.task-row')??[]].map(row=>row.dataset.taskId))===JSON.stringify(ids);},ids);}
async function selected(ids){assert.deepEqual((await p.locator('.task-row[aria-selected=true]').evaluateAll(rows=>rows.map(row=>row.dataset.taskId))).sort(),[...ids].sort());}
async function pair(a,b){await row(a).click();await row(b).click({modifiers:['Shift']});await selected([a,b]);}
async function reset(){
 await h.call('mutation',{changes:tasks.map(value=>({entity:'tasks',value}))});
 await p.evaluate(()=>localStorage.removeItem('slate.manualTaskGroups.v1'));
 await p.reload();await p.locator('[data-category-id="bulk-category"]').click();
 await waitOrder(['A','B','C','D','E']);h.mutationLog.length=0;
}
try{
 p=await h.boot();await h.call('mutation',{changes:[{entity:'categories',value:category},...sections.map(value=>({entity:'sections',value})),...tasks.map(value=>({entity:'tasks',value}))]});await reset();
 await pair('B','C');await p.keyboard.press('Meta+ArrowUp');await waitOrder(['B','C','A','D','E']);await selected(['B','C']);assert.equal(h.mutationLog.length,1);assert.equal(new Set(h.mutationLog[0].map(change=>change.value.id)).size,h.mutationLog[0].length);h.check('Shift-selected contiguous tasks move together in one atomic native request with selection retained');
 h.mutationLog.length=0;await p.keyboard.press('Meta+ArrowDown');await waitOrder(['A','B','C','D','E']);await selected(['B','C']);assert.equal(h.mutationLog.length,1);h.check('Command Down reverses the block move without changing focus selection');
 await row('B').click();await row('D').click({modifiers:['Meta']});await selected(['B','D']);h.mutationLog.length=0;await p.keyboard.press('Meta+ArrowDown');await waitOrder(['A','C','B','E','D']);await selected(['B','D']);assert.equal(h.mutationLog.length,1);await row('B').click({modifiers:['Meta']});await selected(['D']);h.check('Command click adds/removes disjoint tasks and their selected runs move without reversing');
 await pair('E','D');h.mutationLog.length=0;await p.keyboard.press('Meta+ArrowDown');await waitOrder(['A','C','B']);await selected(['E','D']);assert((await h.snapshot()).tasks.filter(task=>['E','D'].includes(task.id)).every(task=>task.sectionId==='bulk-second'));await p.keyboard.press('Meta+ArrowUp');await waitOrder(['A','C','B','E','D']);assert.equal(h.mutationLog.length,2);h.check('A boundary block crosses to the next section and returns in stable order');
 await reset();await pair('B','C');h.setMutationDelay(120);await p.keyboard.press('Meta+ArrowDown');await p.keyboard.press('Meta+ArrowDown');await waitOrder(['A','D','E','B','C']);h.setMutationDelay(0);await selected(['B','C']);assert.equal(h.mutationLog.length,2);h.check('Rapid repeated shortcuts queue against the latest persisted order');
 await reset();await pair('B','C');h.failNextMutation('Synthetic reorder failure');await p.keyboard.press('Meta+ArrowDown');await p.getByRole('status').filter({hasText:'Synthetic reorder failure'}).waitFor();assert.deepEqual(await order(),['A','B','C','D','E']);await selected(['B','C']);assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('slate.manualTaskGroups.v1')||'[]')),[]);await p.keyboard.press('Meta+ArrowDown');await waitOrder(['A','D','B','C','E']);h.check('A failed first reorder preserves data, selection and automatic mode; explicit retry succeeds');
 await row('B').click();await p.keyboard.press('Enter');await p.locator('[data-edit-task-id] input').waitFor();h.mutationLog.length=0;await p.keyboard.press('Meta+ArrowUp');await p.keyboard.press('Meta+ArrowDown');assert.equal(h.mutationLog.length,0);await p.keyboard.press('Escape');h.check('Text editing keeps Command Arrow caret behavior instead of reordering tasks');
 await reset();await row('B').click();await row('Y').click({modifiers:['Shift']});await p.keyboard.press('Meta+ArrowUp');await waitOrder(['B','C','D','E','A','X','Y']);await selected(['B','C','D','E','X','Y']);const snapshot=await h.snapshot();assert(snapshot.tasks.filter(task=>['X','Y'].includes(task.id)).every(task=>task.sectionId==='bulk-main'));h.check('Selections spanning section headings preserve relative order while crossing boundaries');
 await h.screenshot('bulk-reorder');await h.close();p=await h.boot();await p.locator('[data-category-id="bulk-category"]').click();await waitOrder(['B','C','D','E','A','X','Y']);const persisted=await h.snapshot();for(const current of persisted.tasks){const original=tasks.find(task=>task.id===current.id);assert.deepEqual({...current,sectionId:original.sectionId,sortKey:original.sortKey,updatedAt:original.updatedAt},original);}h.check('Cross-section order survives restart while all non-ordering content remains unchanged');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(error){await h.screenshot('failure').catch(()=>{});await h.report(error);throw error;}
