import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';

const h = await nativeHarness('progress');
try {
  const p = await h.boot();
  const today = '2026-12-12', stamp = today + 'T09:00:00+09:00';
  await p.clock.setFixedTime(new Date(stamp));
  const base = {createdAt: stamp, updatedAt: stamp, sortKey: '1000', deletedAt: null};
  const categories = [['p1','제품 개발'],['p2','겨울 전시'],['p3','독서 모임']].map(([id,name],i) =>
    ({...base, id, name, sortKey: '~project-color-v1:' + ['blue','teal','orange'][i] + '|1000'}));
  const sections = [
    ['a','p1','사용자 조사'],['b','p1','첫 화면 디자인'],['c','p2','공간 구성'],
    ['d','p2','작가 인터뷰'],['e','p3','이번 달 모임'],['f','p3','다음 책 선정'],
  ].map(([id,categoryId,name]) => ({...base,id,categoryId,name}));
  const tasks = [];
  function group(sectionId, completed, titles, due, timed = false) {
    const categoryId = sections.find(s => s.id === sectionId).categoryId;
    [...titles, ...Array(completed).fill('기록')].forEach((title,i) => {
      const slot = timed && i === 0;
      tasks.push({...base,id:sectionId+i,title,notes:'',categoryId,sectionId,sortKey:String(i+1).padStart(30,'0'),
        scheduledDate:slot ? today : null,scheduledStartMinute:slot ? 600 : null,scheduledEndMinute:slot ? 660 : null,
        deadlineDate:i === 0 ? due : null,ddayEnabled:false,completedAt:i >= titles.length ? stamp : null});
    });
  }
  group('a',3,['인터뷰 질문 정리','녹취록 검토','인사이트 공유'],today,true);
  group('b',2,['모바일 시안 비교','버튼 배치 검토','색상 대비 확인','아이콘 정리'],'2026-12-17');
  group('c',5,['전시 동선 최종 확인','조명 테스트'],'2026-12-13');
  group('d',2,['작가 소개 글 초안 보내기','사진 원본 요청'],null);
  group('e',1,['발제문 초안 작성','모임 장소 예약','참석자 확인'],'2026-12-22');
  group('f',0,['후보 도서 세 권 추리기'],null);
  await h.call('mutation',{changes:Object.entries({categories,sections,tasks}).flatMap(([entity,values]) =>
    values.map(value => ({entity,value})))});
  await p.reload();
  const home=p.locator('.progress-home'), cards=p.locator('.work-card');
  const card=id=>cards.filter({has:p.getByRole('heading',{name:sections.find(s=>s.id===id).name,exact:true})});
  await card('a').waitFor();
  assert.equal(await cards.count(),6);
  await h.screenshot('all-groups');
  const before=await h.snapshot();
  await card('a').locator('.work-pin').click();
  await card('c').locator('.work-pin').click();
  await card('e').locator('.work-pin').click();
  await p.mouse.move(1,1);
  await h.screenshot('parallel');
  await card('a').locator('.work-expand').click();
  await h.screenshot('choose');
  await card('a').getByRole('button',{name:'지금 하기 · 녹취록 검토'}).click();
  await p.reload();
  await card('a').locator('[data-work-current=a1]').waitFor();
  assert.equal(await p.locator('.work-card[data-pinned=true]').count(),3);
  assert.deepEqual(await h.snapshot(),before);
  h.check('A selected item and three group pins survive reload without changing any tasks');
  await p.getByRole('button',{name:/고정한 그룹/}).click();
  assert.equal(await cards.count(),3);
  await p.reload();
  await card('a').waitFor();
  assert.equal(await cards.count(),3);
  await p.locator('.work-filters input').fill('조사');
  assert.equal(await cards.count(),1);
  await card('a').locator('.work-check').click();
  const after = await h.until(data=>data.tasks.find(item=>item.id==='a1')?.completedAt);
  await card('a').locator('[data-work-current=a0]').waitFor();
  assert.deepEqual(after.tasks.find(t=>t.id==='a0'),before.tasks.find(t=>t.id==='a0'));
  await p.keyboard.press('Meta+z');
  await card('a').locator('[data-work-current=a1]').waitFor();
  await p.locator('.work-filters input').fill('');
  await p.getByRole('button',{name:/7일 이내 마감/}).click();
  assert.equal(await cards.count(),3);
  await card('a').locator('.work-due').click();
  const detail=p.getByRole('complementary',{name:'할 일 자세히'});
  await detail.waitFor();
  await detail.getByRole('button',{name:'상세 패널 닫기'}).click();
  h.check('Filters, completion, automatic next task, undo and nearest deadline work together');
  await p.locator('.work-filters button').first().click();
  await card('d').locator('.work-add').click();
  await p.getByLabel('새 할 일 제목').fill('공유 폴더 정리');
  await p.getByLabel('새 할 일 제목').press('Enter');
  const updated=await h.until(data=>data.tasks.some(t=>t.title==='공유 폴더 정리'));
  const added=updated.tasks.find(t=>t.title==='공유 폴더 정리');
  assert.deepEqual([added.categoryId,added.sectionId,added.scheduledDate,added.scheduledStartMinute],['p2','d',null,null]);
  await card('d').waitFor();
  await p.getByRole('button',{name:'마감일 비교'}).click();
  await p.locator('[data-deadline-project=p1]').waitFor();
  await h.screenshot('deadlines');
  await home.click();
  await card('a').waitFor();
  await p.setViewportSize({width:812,height:680});
  await h.screenshot('compact');
  assert(await p.locator('.progress-board').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await p.setViewportSize({width:1342,height:850});
  await p.evaluate(()=>localStorage.setItem('slate.appearance.v1','theme'));
  await h.call('settings.set',{key:'ui.theme',value:'nyx'});
  await h.call('settings.set',{key:'ui.language',value:'en'});
  await p.reload();
  await p.getByRole('heading',{name:'In progress'}).waitFor();
  await p.locator('html[data-theme=nyx]').waitFor();
  assert.equal(await p.locator('.progress-board').evaluate(node=>getComputedStyle(node).colorScheme),'dark');
  await h.screenshot('dark');
  await p.locator('[data-global-action=timetable]').click();
  await p.reload();
  await p.locator('.time-table').waitFor();
  h.check('Unscheduled group capture, deadline comparison, compact layout and timetable preference work');
  assert.deepEqual(h.errors,[]);
  await h.report();
} catch(error) {
  await h.screenshot('failure').catch(()=>{});
  await h.report(error);
  throw error;
}
