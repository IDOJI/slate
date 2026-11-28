import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';

const book={id:'synthetic_book',title:'A교재',
  chapters:[{id:'ch1',title:'CH 1'},{id:'ch2',title:'CH 2'}],
  steps:[{id:'solve',title:'문제풀이'},{id:'read',title:'문장 스피킹'},{id:'review',title:'오답 분석'}],states:{}};
const remembered=new Map();
let externalUpdate=null;
let openedMaterial='';
const h=await nativeHarness('exam-plan',{
  'study.catalog':()=>[book],
  'study.materials':()=>[{id:'note:synthetic',title:'Synthetic English material'}],
  'study.openMaterial':({material})=>{openedMaterial=material;return true;},
  'study.exchange':({cells,repeats})=>{
    for(const cell of cells)remembered.set(cell.chapter+':'+cell.step,cell.check.status);
    for(const row of repeats)remembered.set(row.task,row.check.status);
    const match=externalUpdate&&cells.find(cell=>cell.chapter+':'+cell.step===externalUpdate.id);
    return {cells:match?[{...match,check:externalUpdate.check}]:[],repeats:[],missing:false};
  },
});
function day(add=0){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+add*86400000));
}
const until=async predicate=>{
  for(let attempt=0;attempt<80;attempt++){
    if(predicate())return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.fail('Study exchange did not reach the expected state');
};
try{
  const p=await h.boot();
  const today=day();
  const at=new Date().toISOString(),base={createdAt:at,updatedAt:at,deletedAt:null,sortKey:'1'};
  await h.call('mutation',{changes:[
    {entity:'categories',value:{...base,id:'exam-project',name:'Synthetic English'}},
    {entity:'sections',value:{...base,id:'exam-group',categoryId:'exam-project',name:'Synthetic TOEFL group'}},
  ]});
  await p.reload();
  await p.locator('[data-global-action=study]').click();
  await p.getByRole('button',{name:'새 공부 계획',exact:true}).click();
  let modal=p.getByRole('dialog',{name:'시험 공부 계획'});
  await modal.getByLabel('시험 이름').fill('Synthetic TOEFL');
  await modal.getByLabel('시험일').fill(day(3));
  await modal.getByLabel('프로젝트').selectOption('exam-project');
  await modal.getByLabel('그룹').selectOption('exam-group');
  await modal.getByLabel('공부할 내용').fill('1) A교재 완료(1회독 풀이, 영어 문장 낭독, 오답 문제 체크)\n2) B교재 완료(풀이, 낭독, 오답)\n3) GPT 문장 매일 반복');
  await modal.getByRole('button',{name:'공부 항목 확인'}).click();
  assert.equal(await modal.locator('fieldset').first().getByLabel('Daily Study 교재').inputValue(),book.id);
  const manual=modal.locator('fieldset').nth(1);
  await manual.getByLabel('마지막 챕터').fill('2');
  await modal.getByLabel('Daily Study 영어 자료').fill('synthetic');
  await modal.getByRole('button',{name:'Synthetic English material'}).click();
  await modal.getByText('공부 요일·시간').click();
  const week=modal.getByRole('group',{name:'교재 공부 요일'});
  for(const day of await week.getByRole('checkbox').all())if(!await day.isChecked())await day.check();
  await modal.getByRole('button',{name:'날짜별 미리보기'}).click();
  assert.equal(await modal.locator('tbody tr').count(),15);
  await modal.getByRole('button',{name:'한 번에 저장'}).click();
  await modal.waitFor({state:'hidden'});
  const plan=p.locator('.study-plan-card').filter({hasText:'Synthetic TOEFL'});
  await plan.waitFor();
  assert.equal(await plan.locator('[data-study-task]').count(),9);
  const rows=await h.snapshot();
  const stage=rows.tasks.find(task=>task.title==='A교재 · 영어 문장 낭독'&&!task.id.startsWith('slate_'));
  assert.equal(stage.sectionId,'exam-group');
  const reflect=()=>h.snapshot().then(data=>data.tasks.find(task=>task.id===stage.id).notes);

  await p.locator('[data-global-action=timetable]').click();
  const session=p.locator('[data-timetable-task]').filter({hasText:'A교재 · 영어 문장 낭독'});
  await session.dblclick();
  const panel=p.locator('.detail-panel');
  await panel.getByRole('checkbox',{name:'CH 1 완료',exact:true}).check();
  await until(()=>remembered.get('ch1:read')==='done');
  assert.match(await reflect(),/"id":"ch1","title":"CH 1","completed":true/);
  assert.equal(remembered.get('ch2:read'),'pending');
  assert.equal(remembered.get('ch1:solve'),'pending');
  externalUpdate={id:'ch1:read',check:{status:'pending',at:new Date(Date.now()+1000).toISOString()}};
  await p.evaluate(()=>window.dispatchEvent(new Event('slate-daily-study-changed')));
  await h.until(data=>data.tasks.find(task=>task.id===stage.id).notes.includes('"id":"ch1","title":"CH 1","completed":false'));
  await panel.getByRole('button',{name:'상세 패널 닫기'}).click();
  externalUpdate=null;

  await p.locator('[data-global-action=dday]').click();
  await p.locator('#dday-timeline-tab').click();
  const timeline=p.locator('.study-timeline').locator('[data-study-task]').filter({hasText:'A교재 · 영어 문장 낭독'});
  await timeline.first().locator('summary').click();
  assert(!await timeline.first().getByRole('checkbox',{name:'CH 1',exact:true}).isChecked());
  await p.locator('[data-category-id=exam-project]').click();
  const taskRow=p.locator('.task-row[data-task-id="'+stage.id+'"]');
  await taskRow.click();
  await p.keyboard.press('Meta+Enter');
  assert(!await panel.getByRole('checkbox',{name:'CH 1 완료',exact:true}).isChecked());
  await panel.getByRole('button',{name:'상세 패널 닫기'}).click();

  await p.locator('[data-global-action=study]').click();
  const repeat=plan.locator('[data-study-task]').filter({hasText:'GPT 문장'}).filter({has: p.locator('time[datetime="'+today+'"]')});
  const id=await repeat.getAttribute('data-study-task');
  await repeat.getByRole('button',{name:'Daily Study에서 자료 열기'}).click();
  await until(()=>openedMaterial==='note:synthetic');
  await repeat.getByRole('checkbox').click();
  await until(()=>remembered.get(id)==='done');
  await plan.getByRole('button',{name:'공부 추가'}).click();
  modal=p.getByRole('dialog',{name:'시험에 공부 추가'});
  await modal.getByLabel('공부할 내용').fill('추가 교재(복습)');
  await modal.getByRole('button',{name:'공부 항목 확인'}).click();
  await modal.getByRole('button',{name:'날짜별 미리보기'}).click();
  await modal.getByRole('button',{name:'한 번에 저장'}).click();
  await modal.waitFor({state:'hidden'});
  assert.equal(await plan.locator('[data-study-task]').count(),10);
  h.check('Exam preview, shared timetable checklist, Daily Study update, and append');
  await h.report();
} catch(error) {
  await h.screenshot('failure').catch(()=>{});
  await h.report(error);
  throw error;
}
