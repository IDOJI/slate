import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('section-move');
try{
 let p=await h.boot();const now=new Date().toISOString(),base={createdAt:now,updatedAt:now,deletedAt:null,sortKey:'0000000010'};
 const category={...base,id:'move-destination',name:'이동 대상'};
 const section={...base,id:'moving-section',categoryId:'inbox',name:'공부 계획'},other={...base,id:'existing-section',categoryId:category.id,name:'기존 섹션'};
 const tasks=['진행 중','완료 항목','휴지통 항목'].map((title,i)=>({...base,id:`move-task-${i}`,categoryId:'inbox',sectionId:section.id,title,notes:'유지할 메모',sortKey:String(i+1).padStart(30,'0'),scheduledDate:'2026-09-16',scheduledStartMinute:600,scheduledEndMinute:630,deadlineDate:'2026-09-20',ddayEnabled:true,completedAt:i===1?now:null,deletedAt:i===2?now:null}));
 await h.call('mutation',{changes:[{entity:'categories',value:category},...[section,other].map(value=>({entity:'sections',value})),...tasks.map(value=>({entity:'tasks',value}))]});await h.close();p=await h.boot();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 await p.locator('[data-section-id="moving-section"]').click();await p.keyboard.press('Control+Shift+m');await p.getByRole('dialog',{name:'섹션 전체 이동'}).waitFor();assert.equal(await p.getByRole('dialog',{name:'섹션 전체 이동'}).getByRole('option',{name:/수집함/}).count(),0);await p.keyboard.press('Escape');assert.equal((await h.snapshot()).sections.find(s=>s.id===section.id).categoryId,'inbox');h.check('Shortcut opens destination picker; cancel preserves section');
 await p.getByRole('button',{name:'공부 계획 섹션 이동',exact:true}).click();await p.getByRole('combobox',{name:'카테고리 검색',exact:true}).fill('이동 대상');await p.keyboard.press('Enter');
 const after=await h.until(d=>d.sections.find(s=>s.id===section.id).categoryId===category.id);await p.getByRole('heading',{name:'이동 대상',exact:true}).waitFor();
 for(const before of tasks){const t=after.tasks.find(t=>t.id===before.id);assert.equal(t.categoryId,category.id);assert.deepEqual({...t,categoryId:before.categoryId,updatedAt:before.updatedAt},before);}h.check('Active completed and trashed tasks retain IDs order notes dates and status');
 assert(after.sections.find(s=>s.id===section.id).sortKey>other.sortKey);assert.equal(await p.locator('[data-section-id="moving-section"]').count(),1);h.check('Destination opens with moved section appended');
 await p.locator('[data-section-id="moving-section"]').click();await p.keyboard.press('Control+Shift+m');await p.getByRole('combobox',{name:'카테고리 검색',exact:true}).fill('수집함');await p.keyboard.press('Enter');await h.until(d=>d.sections.find(s=>s.id===section.id).categoryId==='inbox');h.check('Keyboard move back to inbox');
 await p.getByRole('heading',{name:'수집함',exact:true}).waitFor();await p.locator('[data-task-id="move-task-0"]').click();await p.keyboard.press('Control+Shift+m');await p.getByRole('dialog',{name:'할 일 1개 이동'}).waitFor();await p.keyboard.press('Escape');h.check('Task move shortcut still opens task picker');
 await h.close();p=await h.boot();const saved=await h.snapshot();assert(saved.tasks.filter(t=>t.sectionId===section.id).every(t=>t.categoryId==='inbox'));h.check('Moved section and tasks persist after restart');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
