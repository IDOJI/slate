import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';

const day='2026-12-05',previous='2026-12-04',stamp=new Date(day+'T18:59:00+09:00');
const h=await nativeHarness('day-plan',{
  'google.status':()=>({mode:'ical',connected:true,configured:true,connecting:false,lastError:''}),
  'google.calendars':()=>({items:[{id:'ical-test',summary:'Test calendar',source:'ical',accessRole:'reader',primary:true}]}),
  'google.events':()=>({items:[{id:'meeting',summary:'Fixed appointment',
    start:{dateTime:day+'T19:20:00+09:00'},end:{dateTime:day+'T19:35:00+09:00'}}]}),
});
try {
  const p=await h.boot();
  await p.clock.setFixedTime(stamp);
  const base={categoryId:'inbox',sectionId:null,sortKey:'1',notes:'Keep this memo',scheduledDate:day,
    scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,
    createdAt:stamp.toISOString(),updatedAt:stamp.toISOString()};
  const late={...base,id:'late',title:'지난 마감',scheduledDate:previous,deadlineDate:previous};
  const due={...base,id:'due',title:'오늘 마감',deadlineDate:day};
  const overflow={...base,id:'overflow',title:'오늘 긴 작업',scheduledStartMinute:1140,scheduledEndMinute:1200};
  const fixed={...base,id:'fixed',title:'시간 고정',scheduledStartMinute:1215,scheduledEndMinute:1230};
  const future={...base,id:'future',title:'내일 작업',scheduledDate:'2026-12-06'};
  await h.call('mutation',{changes:[late,due,overflow,fixed,future].map(value=>({entity:'tasks',value}))});
  await p.reload();
  await p.getByLabel('시간표 날짜',{exact:true}).fill(previous);
  await p.getByRole('button',{name:'오늘 일정 짜기',exact:true}).click();
  const modal=p.getByRole('dialog',{name:'오늘 일정 짜기'}),row=id=>modal.locator('[data-day-plan-task="'+id+'"]');
  assert.equal(await modal.getByLabel('배치 시작').inputValue(),'19:00');
  assert.equal(await row('future').count(),0);
  await modal.getByLabel('배치 종료').fill('20:45');
  await modal.getByRole('checkbox',{name:'시간 고정 배치 대상'}).uncheck();
  await modal.getByRole('spinbutton',{name:'오늘 마감 소요 시간(분)'}).fill('15');
  await row('late').getByText('19:35–20:05').waitFor();
  await row('due').getByText('19:00–19:15').waitFor();
  assert(await row('overflow').getByText('시간 배치 해제').isVisible());
  assert(await row('fixed').getByText('현재 시간 유지').isVisible());
  assert(await modal.getByText('빈 시간 75분').isVisible());
  h.check('Today and overdue work share a preview and avoid fixed slots and today’s calendar');
  await h.screenshot('preview');

  h.failNextMutation('Synthetic retry');
  await modal.getByRole('button',{name:'시간표에 적용'}).click();
  await modal.getByRole('alert').waitFor();
  assert.deepEqual((await h.snapshot()).tasks,[late,due,overflow,fixed,future]);
  await modal.getByRole('button',{name:'시간표에 적용'}).click();
  await modal.waitFor({state:'hidden'});
  const byId=new Map((await h.snapshot()).tasks.map(task=>[task.id,task]));
  assert.equal(byId.get('late').scheduledDate,day);
  assert.equal(byId.get('late').scheduledStartMinute,1175);
  assert.equal(byId.get('late').deadlineDate,previous);
  assert.equal(byId.get('due').scheduledStartMinute,1140);
  assert.equal(byId.get('overflow').scheduledStartMinute,null);
  assert.equal(byId.get('overflow').notes,base.notes);
  assert.deepEqual(byId.get('fixed'),fixed);
  assert.deepEqual(byId.get('future'),future);
  await p.locator('[data-timetable-task=late]').waitFor();
  await p.locator('[data-timetable-task=due]').waitFor();
  h.check('A failed apply leaves all rows intact; retry saves the same task IDs and deadlines');
  assert.deepEqual(h.errors,[]);
  await h.report();
} catch(error){await h.screenshot('failure').catch(()=>{});await h.report(error);throw error;}
