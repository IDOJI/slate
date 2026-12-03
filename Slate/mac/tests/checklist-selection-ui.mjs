import assert from 'node:assert/strict';
import path from 'node:path';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';

const host=process.argv[2]??'mac',mod=host==='mac'?'Meta':'Control';
const h=await nativeHarness('checklist-selection-'+host);
const marker='\n\n<!-- slate-subtasks:v1 -->\n';
const rows=task=>task.notes.includes(marker)?JSON.parse(task.notes.split(marker).at(-1)):[];
try {
  const p=await h.boot({host}),at=new Date().toISOString();
  const children=['영어 문장 낭독','단어 복습','스피킹 녹음','오답 확인','연습 문제 풀이'].map((title,i)=>({id:'abcde'[i],title,completed:i===1}));
  const source={id:'source',title:'이번 주 공부',notes:'Source memo'+marker+JSON.stringify(children),categoryId:'inbox',sectionId:null,sortKey:'1',
    scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:at,updatedAt:at};
  const target={...source,id:'target',title:'다음 주 공부',notes:'Target memo',sortKey:'2'};
  await h.call('mutation',{changes:[source,target].map(value=>({entity:'tasks',value}))});
  await p.reload(); await p.locator('[data-global-action=inbox]').click();
  const taskRow=id=>p.locator('[data-task-id="'+id+'"]');
  await taskRow('source').click(); await p.keyboard.press(mod+'+Enter');
  const section=p.locator('.subtasks'),row=id=>section.locator('[data-subtask-id="'+id+'"]');
  const grip=id=>row(id).locator('.checklist-grip');
  const text=id=>row(id).locator('textarea');
  const picked=()=>section.locator('[data-picked=true]').evaluateAll(els=>els.map(el=>el.dataset.subtaskId));
  const order=ids=>h.until(data=>rows(data.tasks.find(t=>t.id==='source')).map(item=>item.id).join('')===ids);
  await section.waitFor();
  await text('a').click(); await text('c').click({modifiers:['Shift']});
  assert.deepEqual(await picked(),['a','b','c']);
  // macOS translates a physical Ctrl-click into a secondary click, even in a simulated Windows host.
  if(host==='windows' && process.platform==='darwin') await text('b').dispatchEvent('click',{button:0,ctrlKey:true});
  else await text('b').click({modifiers:[mod]});
  assert.deepEqual(await picked(),['a','c']);
  await grip('c').press(mod+'+ArrowDown'); await order('bdace');
  await grip('a').dragTo(row('b'),{targetPosition:{x:40,y:3}}); await order('acbde');
  assert.deepEqual(await picked(),['a','c']);
  h.check('Range and discontiguous selection move as an ordered block with keyboard and drag');

  await section.getByRole('button',{name:'선택 해제'}).click();
  await section.getByRole('button',{name:'선택',exact:true}).click();
  await text('c').click(); await text('b').click();
  await section.screenshot({path:path.join(h.run,'selected.png')});
  await section.getByRole('button',{name:'다른 할 일로…'}).click();
  const dialog=p.getByRole('dialog',{name:'다른 할 일로 이동'});
  await dialog.getByRole('searchbox').fill('다음 주');
  h.failNextMutation('Synthetic retry');
  await dialog.getByRole('button',{name:/다음 주 공부/}).click();
  await dialog.getByRole('alert').waitFor();
  await order('acbde');
  assert.deepEqual(rows((await h.snapshot()).tasks.find(t=>t.id==='target')),[]);
  await dialog.getByRole('button',{name:/다음 주 공부/}).click();
  await dialog.waitFor({state:'hidden'}); await order('ade');
  const moved=rows((await h.snapshot()).tasks.find(t=>t.id==='target'));
  assert.deepEqual(moved,[children[2],children[1]]);
  assert.equal(await row('c').count(),0);
  h.check('Searchable move and failure retry preserve row metadata and save both tasks together');

  await grip('a').click();await grip('d').click();
  await grip('a').dragTo(taskRow('target'));await order('e');
  assert.deepEqual(rows((await h.snapshot()).tasks.find(t=>t.id==='target')).map(item=>item.id),['c','b','a','d']);
  await text('e').fill('새 이름');await h.until(data=>rows(data.tasks.find(t=>t.id==='source'))[0].title==='새 이름');
  await p.reload();await p.locator('[data-global-action=inbox]').click();await taskRow('target').click();await p.keyboard.press(mod+'+Enter');
  assert(await row('b').getByRole('checkbox').isChecked());
  assert.equal(await section.locator('[data-subtask-id]').count(),4);
  await grip('c').click();await grip('c').press('Shift+ArrowDown');
  assert.deepEqual(await picked(),['c','b']);
  await grip('b').press(mod+'+a');assert.equal((await picked()).length,4);
  await grip('b').press(mod+'+k');
  await h.until(data=>rows(data.tasks.find(t=>t.id==='target')).every(item=>item.completed));
  assert.equal((await h.snapshot()).tasks.find(t=>t.id==='target').completedAt,null);
  await grip('b').press(mod+'+Shift+m');
  await dialog.waitFor();await p.keyboard.press('Escape');
  await grip('b').press(mod+'+Backspace');
  assert.equal((await h.snapshot()).tasks.find(t=>t.id==='target').deletedAt,null);
  await grip('b').press('Escape');assert.deepEqual(await picked(),[]);
  h.check('Drop onto a task, continued typing, restart and keyboard selection retain identities');
  assert.deepEqual(h.errors,[]);await h.report();
} catch(error){await h.screenshot('failure').catch(()=>{});await h.report(error);throw error;}
