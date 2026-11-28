import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';

const h=await nativeHarness('conflict-copy-visibility');
try{
  const page=await h.boot();
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const timestamp=new Date().toISOString();
  const task=(id,title,start)=>({id,title,categoryId:'inbox',sectionId:null,notes:'',sortKey:id,
    scheduledDate:date,scheduledStartMinute:start,scheduledEndMinute:start+30,deadlineDate:null,ddayEnabled:false,
    completedAt:null,deletedAt:null,createdAt:timestamp,updatedAt:timestamp});
  const original=task('synthetic-original','Original',560);
  const similarName=task('synthetic-name','Handwritten (충돌 사본)',590);
  const copy=task('conflict_'+'a'.repeat(32),'Original (충돌 사본)',620);
  const nested=task('conflict_'+'b'.repeat(32),'Original (충돌 사본) (충돌 사본)',650);
  await h.call('mutation',{changes:[original,similarName,copy,nested].map(value=>({entity:'tasks',value}))});
  await page.reload();
  const block=id=>page.locator('[data-timetable-task="'+id+'"]');
  await block(original.id).waitFor();
  assert.equal(await block(similarName.id).count(),1);
  assert.equal(await block(copy.id).count()+await block(nested.id).count(),0);
  const snapshot=await h.snapshot();
  const showCopies=async checked=>{
    await page.keyboard.press('Meta+,');
    const settings=page.getByRole('dialog',{name:'설정',exact:true});
    await settings.getByRole('tab',{name:'동기화',exact:true}).click();
    await settings.getByRole('checkbox',{name:'기존 충돌 사본 표시'}).setChecked(checked);
    await settings.getByRole('button',{name:'설정 닫기',exact:true}).click();
  };
  await showCopies(true);
  await block(copy.id).waitFor();
  await block(nested.id).waitFor();
  await showCopies(false);
  assert.equal(await block(copy.id).count()+await block(nested.id).count(),0);
  assert.deepEqual(await h.snapshot(),snapshot);
  assert.deepEqual(h.errors,[]);
  h.check('Archived conflict copies can be revealed and hidden without mutating stored tasks.');
  await h.report();
}catch(error){
  await h.screenshot('failure').catch(()=>{});
  await h.report(error);
  throw error;
}
