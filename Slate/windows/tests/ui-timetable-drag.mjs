import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.4';
const h=await nativeHarness('timetable-drag');let page;
const nav=name=>page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:new RegExp(`^${name}`)}).click();
async function create(title){await page.keyboard.press('Control+n');const input=page.getByRole('combobox',{name:'새 할 일 제목',exact:true});await input.fill(`${title} @오늘`);await page.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title===title));await input.waitFor({state:'hidden'});}
const task=(data,title)=>data.tasks.find(t=>t.title===title);
const block=title=>page.locator('.timetable-block').filter({has:page.getByText(title,{exact:true})});
async function trace(){return page.evaluate(()=>window.dragEvents??[]);}
try{
  page=await h.boot();assert.equal((await h.call('metadata')).version,process.env.SLATE_EXPECTED_VERSION||'0.4.0');
  await create('마우스 시간 배치');await create('취소할 드래그');await nav('Time Table');
  await page.evaluate(()=>{window.dragEvents=[];for(const type of ['pointerdown','pointerup','pointercancel','dragstart','dragenter','dragover','drop','dragend'])document.addEventListener(type,e=>window.dragEvents.push({type,x:e.clientX,y:e.clientY,target:e.target.className,types:e.dataTransfer?[...e.dataTransfer.types]:undefined}),true);});
  const source=page.getByRole('button',{name:'마우스 시간 배치',exact:true}),slot=page.getByRole('button',{name:'10:00에 새 할 일',exact:true});
  await slot.scrollIntoViewIfNeeded();await source.dragTo(slot,{sourcePosition:{x:30,y:4},targetPosition:{x:60,y:4}});
  try{await h.until(d=>task(d,'마우스 시간 배치').scheduledStartMinute===600);}catch(error){process.stdout.write(`DRAG_TRACE ${JSON.stringify(await trace())}\n`);throw error;}
  assert.equal(task(await h.snapshot(),'마우스 시간 배치').scheduledEndMinute,660);h.check('Real mouse drag from an unplaced chip persists a 10:00–11:00 block');
  const current=block('마우스 시간 배치');await current.scrollIntoViewIfNeeded();
  const destination=page.getByRole('button',{name:'12:00에 새 할 일',exact:true});await destination.scrollIntoViewIfNeeded();
  await current.dragTo(destination,{sourcePosition:{x:35,y:4},targetPosition:{x:80,y:4}});
  await h.until(d=>task(d,'마우스 시간 배치').scheduledStartMinute===720);assert.equal(task(await h.snapshot(),'마우스 시간 배치').scheduledEndMinute,780);h.check('Real mouse block dragging preserves duration while changing the start time');
  const handle=block('마우스 시간 배치').getByRole('button',{name:'마우스 시간 배치 종료 시간 조절',exact:true});await handle.scrollIntoViewIfNeeded();
  const bounds=await handle.boundingBox();assert(bounds);
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2+60,{steps:12});await page.mouse.up();
  await h.until(d=>task(d,'마우스 시간 배치').scheduledEndMinute>780);const resized=task(await h.snapshot(),'마우스 시간 배치');assert.equal(resized.scheduledStartMinute,720);h.check('Real pointer resize changes the end time without moving the start');
  const cancelled=page.getByRole('button',{name:'취소할 드래그',exact:true});await cancelled.scrollIntoViewIfNeeded();const cancelBounds=await cancelled.boundingBox();assert(cancelBounds);
  await page.mouse.move(cancelBounds.x+20,cancelBounds.y+8);await page.mouse.down();await page.mouse.move(80,200,{steps:12});await page.mouse.up();await page.waitForTimeout(100);assert.equal(task(await h.snapshot(),'취소할 드래그').scheduledStartMinute,null);h.check('Dropping outside the timetable does not schedule an unplaced task');
  await h.screenshot('pointer-drag-and-resize');const saved=await h.snapshot();await h.close();page=await h.boot();assert.deepEqual(await h.snapshot(),saved);h.check('Restart preserves pointer-assigned and resized time blocks');
  await h.close();assert.deepEqual(h.errors,[]);h.check('No React or JavaScript runtime errors');await h.report();
}catch(error){try{process.stdout.write(`DRAG_TRACE ${JSON.stringify(await trace())}\n`);await h.screenshot('failure');}catch{}await h.report(error);process.stderr.write(`${error.stack}\n`);try{await h.close();}catch{}process.exitCode=1;}
