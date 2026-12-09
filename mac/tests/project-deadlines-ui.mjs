import assert from 'node:assert/strict';
import {nativeHarness} from './isolated-shared-ui-harness.mjs';

const harness = await nativeHarness('project-deadlines');
try {
  let page = await harness.boot();
  const [overdue, today, upcoming, revised] = await page.evaluate(() => [-7, 0, 14, 21].map(offset => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return new Intl.DateTimeFormat('sv-SE', {year: 'numeric', month: '2-digit', day: '2-digit'}).format(date);
  }));
  const stamp = new Date().toISOString();
  const base = {sortKey: 'a', createdAt: stamp, updatedAt: stamp, deletedAt: null};
  const projects = ['Alpha', 'Beta', 'Delta', 'Zeta'];
  const task = (id, categoryId, deadlineDate, patch = {}) => ({
    ...base, id, categoryId, deadlineDate, title: id, sectionId: null, notes: '',
    scheduledDate: null, scheduledStartMinute: null, scheduledEndMinute: null,
    ddayEnabled: false, completedAt: null, ...patch,
  });
  await harness.call('mutation', {changes: [
    ...projects.map(id => ({entity: 'categories', value: {...base, id, name: id}})),
    ...[
      task('Old deadline', 'Alpha', overdue),
      task('Release task', 'Beta', upcoming),
      task('Early milestone', 'Beta', today, {ddayEnabled: true}),
      task('Delivery', 'Delta', upcoming),
      task('Undated task', 'Zeta', null),
    ].map(value => ({entity: 'tasks', value})),
  ]});
  await harness.close();
  page = await harness.boot();
  const openDday = () => page.locator('[data-global-action=dday]').click();
  const board = () => page.getByRole('region', {name: '프로젝트 마감일 비교'});
  const comparisonTab = () => page.getByRole('tab', {name: '프로젝트 마감일', exact: true});
  await openDday();
  await page.getByRole('tab', {name: '타임라인', exact: true}).focus();
  await page.keyboard.press('ArrowRight');
  await board().waitFor();
  assert.equal(await comparisonTab().getAttribute('aria-selected'), 'true');
  assert.deepEqual(await board().locator('[data-deadline-project] > button').allTextContents(), projects);
  assert.equal(await board().locator('[data-deadline-project=Zeta]').getByText('마감일 없음').count(), 1);
  const marker = name => board().getByRole('button', {name});
  const markerPosition = name => marker(name).evaluate(button => button.getBoundingClientRect().top);
  assert.equal(await marker(/Beta.*Release task/).innerText(), 'D-14');
  assert.equal(await marker(/Alpha.*Old deadline/).innerText(), 'D+7');
  assert.equal(await markerPosition(/Beta.*Release task/), await markerPosition(/Delta.*Delivery/));
  assert(await markerPosition(/Alpha.*Old deadline/) < await markerPosition(/Beta.*Release task/));
  harness.check('Keyboard opens a project board with aligned deadlines and visible undated projects');

  await marker(/Beta.*Release task/).click();
  const detail = page.getByRole('complementary', {name: '할 일 자세히'});
  const deadline = detail.getByLabel('마감일', {exact: true});
  assert.equal(await deadline.inputValue(), upcoming);
  await deadline.fill(revised);
  await harness.until(data => data.tasks.some(item => item.id === 'Release task' && item.deadlineDate === revised));
  await marker(/Beta.*Release task/).filter({hasText: 'D-21'}).waitFor();
  await detail.getByRole('button', {name: '상세 패널 닫기'}).click();
  await board().getByRole('button', {name: 'Beta', exact: true}).click();
  await page.getByRole('heading', {name: 'Beta', exact: true}).waitFor();
  assert.equal(await board().count(), 0);
  harness.check('Markers open the source task, track date edits and headings open the project');

  await harness.close();
  page = await harness.boot();
  await openDday();
  await board().waitFor();
  await comparisonTab().focus();
  await page.keyboard.press('End');
  await page.locator('.dday-calendar').waitFor();
  await page.keyboard.press('Home');
  await page.locator('#dday-timeline-tab[aria-selected="true"]').waitFor();
  await page.keyboard.press('ArrowRight');
  await board().waitFor();
  await page.setViewportSize({width: 920, height: 740});
  const scroll = await board().evaluate(region => {
    const axis = region.querySelector('.project-deadlines-axis');
    const left = axis.getBoundingClientRect().left;
    region.scrollLeft = region.scrollWidth;
    return {scrolled: region.scrollLeft > 0, axisStayed: axis.getBoundingClientRect().left === left};
  });
  assert.deepEqual(scroll, {scrolled: true, axisStayed: true});
  assert.equal(harness.mutationLog.filter(changes => changes.some(change => change.entity === 'tasks')).length, 2);
  assert.deepEqual(harness.errors, []);
  harness.check('The chosen tab survives reload and the axis stays visible during horizontal scrolling');
  await harness.report();
} catch (error) {
  await harness.report(error);
  throw error;
}
