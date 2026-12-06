import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';

const h = await nativeHarness('task-map');
try {
  const p = await h.boot();
  const stamp = '2026-12-01T12:00:00Z';
  const base = {sortKey:'1000',createdAt:stamp,updatedAt:stamp,deletedAt:null};
  const categories = [{...base,id:'research',name:'연구 발표'}];
  const sections = ['자료 준비','분석','발표'].map((name,i)=>({...base,id:'g'+i,categoryId:'research',name}));
  const rows = [['a','g0','연구 질문 정리'],['b','g1','분석 결과 검토'],['c','g2','발표 초안 작성'],['d','g0','참고 자료 모으기'],['e','g2','리허설 일정 잡기']];
  const tasks = rows.map(([id,sectionId,title])=>({...base,id,categoryId:'research',sectionId,title,notes:'',scheduledDate:null,deadlineDate:null,scheduledStartMinute:null,scheduledEndMinute:null,ddayEnabled:false,completedAt:null}));
  await h.call('mutation',{changes:Object.entries({categories,sections,tasks}).flatMap(([entity,items])=>items.map(value=>({entity,value})))});
  await p.reload();
  await p.locator('[data-global-action=map]').click();
  const card=id=>p.locator('[data-map-task="'+id+'"]'), port=id=>card(id).locator('.map-port');
  await card('a').waitFor();
  assert.equal(await p.locator('.map-hub').count(),3);
  assert.equal(await p.locator('.map-branches path').count(),5);

  await port('a').click(); await port('b').click();
  await port('b').click(); await port('c').click();
  await port('c').click(); await port('a').click();
  await p.getByText(/순환 관계가 생깁니다/).waitFor();
  await p.locator('.map-caption button').click();
  assert.equal(await p.locator('.map-edge').count(),2);
  await card('b').getByText('선행 1개 남음').waitFor();
  h.check('Shows project groups, directed dependencies and rejects cycles');

  const title=card('d').locator('.map-title');
  const old=await card('d').evaluate(el=>el.offsetLeft);
  const rect=await title.boundingBox();
  await p.mouse.move(rect.x+10,rect.y+8);await p.mouse.down();
  await p.mouse.move(rect.x+122,rect.y+100,{steps:12});await p.mouse.up();
  const x=await card('d').evaluate(el=>el.offsetLeft);
  assert.equal(x,old+112);
  assert.equal(await p.locator('.detail-top').count(),0);
  await p.reload();await card('d').waitFor();
  assert.equal(await card('d').evaluate(el=>el.offsetLeft),x);
  assert.equal(await p.locator('.map-edge').count(),2);
  assert.deepEqual((await h.snapshot()).tasks,tasks);
  h.check('Dragging and reload preserve positions and links without editing task rows');
  await h.screenshot('map');

  await card('a').locator('.map-title').click();
  const input=p.getByLabel('할 일 제목 수정');
  await input.fill('연구 질문 확정');await input.press('Tab');
  await p.getByLabel('상세 패널 닫기').click();
  await card('a').getByText('연구 질문 확정').waitFor();
  await card('a').locator('.map-check').click();
  await card('b').getByText('선행 완료').waitFor();
  await p.getByLabel('완료 포함').check();
  await port('a').click();await port('b').click();
  assert.equal(await p.locator('.map-edge').count(),1);
  await p.locator('.map-tools select').selectOption('research');
  await p.locator('.map-tools .primary').click();
  await p.getByLabel('새 할 일 제목').fill('새 도표 추가');
  await p.locator('.draft-row button[type=submit]').click();
  await p.locator('.map-title').getByText('새 도표 추가',{exact:true}).waitFor();
  assert.equal((await h.snapshot()).tasks.find(task=>task.title==='새 도표 추가').categoryId,'research');
  h.check('Edits, completion, removal of a link and new tasks update in the same map');
  assert.deepEqual(h.errors,[]);
  await h.report();
} catch(error) {await h.screenshot('failure').catch(()=>{});await h.report(error);throw error;}
