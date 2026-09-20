import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('section-fold');
try{
 const page=await h.boot();
 const now=new Date().toISOString(),base={createdAt:now,updatedAt:now,deletedAt:null};
 const sections=Array.from({length:12},(_,i)=>({...base,id:`fold-section-${i}`,categoryId:'inbox',name:`Section ${i+1}`,sortKey:String((i+1)*1024).padStart(12,'0')}));
 const tasks=sections.flatMap((s,i)=>Array.from({length:3},(_,j)=>({...base,id:`fold-task-${i}-${j}`,categoryId:'inbox',sectionId:s.id,title:`Task ${i+1}-${j+1}`,notes:'',sortKey:String((j+1)*1024).padStart(12,'0'),scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null})));
 await h.call('mutation',{changes:[...sections.map(value=>({entity:'sections',value})),...tasks.map(value=>({entity:'tasks',value}))]});
 await h.close();const p=await h.boot();
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^수집함/}).click();
 const body=p.locator('#section-body-fold-section-0');
 await p.locator('[data-section-id="fold-section-0"]').click();
 await p.keyboard.press('ArrowLeft');await p.keyboard.press('ArrowLeft');assert.equal(await body.isVisible(),false);
 await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');assert.equal(await body.isVisible(),true);h.check('Selected heading Left collapses and Right expands idempotently');
 await p.locator('[data-task-id="fold-task-0-0"]').click();await p.keyboard.press('ArrowLeft');assert.equal(await body.isVisible(),true);h.check('Task selection does not trigger section folding');
 await p.locator('[data-section-id="fold-section-0"]').click();await p.keyboard.press('Control+n');await p.keyboard.press('ArrowLeft');assert.equal(await body.isVisible(),true);await p.keyboard.press('Escape');h.check('Draft editing preserves arrow keys and remains visible');
 await p.getByRole('button',{name:'Section 1 섹션 접기',exact:true}).click();assert.equal(await body.isVisible(),false);assert.equal(await p.getByRole('button',{name:'Section 1 섹션 펼치기',exact:true}).getAttribute('aria-expanded'),'false');
 await p.keyboard.press('ArrowDown');assert.equal(await p.locator('[data-section-id="fold-section-1"]').getAttribute('class').then(c=>c.includes('section-selected')),true);h.check('Collapse hides tasks and arrow navigation skips them');
 await p.getByRole('button',{name:'Section 1 섹션 펼치기',exact:true}).click();assert.equal(await body.isVisible(),true);h.check('Expand restores task rows');
 await p.getByRole('button',{name:'Section 12 섹션 접기',exact:true}).click();
 await p.getByRole('combobox',{name:'섹션 바로가기'}).selectOption('fold-section-11');
 await p.waitForFunction(()=>document.querySelector('#section-body-fold-section-11').hidden===false);
 const box=await p.locator('[data-section-id="fold-section-11"]').boundingBox();assert(box.y>=0&&box.y<500);h.check('Jump opens collapsed destination and scrolls to heading');
 await p.getByRole('button',{name:'Section 12 섹션 접기',exact:true}).click();await p.keyboard.press('Control+n');
 await p.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('New in folded');await p.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title==='New in folded'&&t.sectionId==='fold-section-11'));assert.equal(await p.locator('#section-body-fold-section-11').isVisible(),true);h.check('Ctrl N reveals draft and creates task in collapsed selected section');
 await p.getByRole('button',{name:'Section 1 섹션 접기',exact:true}).click();await p.keyboard.press('Control+f');await p.getByRole('combobox',{name:'할 일 검색'}).fill('Task 1-1');assert.equal(await p.locator('[data-task-id="fold-task-0-0"]').isVisible(),true);h.check('Search includes tasks from collapsed sections');
 await p.keyboard.press('Escape');await h.screenshot('sections');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
