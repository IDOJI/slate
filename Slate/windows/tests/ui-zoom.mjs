import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';
const h=await nativeHarness('zoom');
try{
 let page=await h.boot();const width=await page.evaluate(()=>innerWidth);
 async function zoom(key,value){await page.keyboard.press(key);for(let i=0;i<30;i++){if(await h.call('ui.zoom.get')===value)return;await page.waitForTimeout(50);}assert.equal(await h.call('ui.zoom.get'),value);}
 await zoom('Control+=',1.1);assert((await page.evaluate(()=>innerWidth))<width);h.check('Ctrl equals enlarges actual viewport');
 await zoom('Control+Shift+=',1.2);h.check('Ctrl plus enlarges');await zoom('Control+-',1.1);await zoom('Control+0',1);h.check('Ctrl minus and reset work');
 await page.keyboard.press('Control+n');const input=page.getByRole('combobox',{name:'새 할 일 제목',exact:true});await input.fill('unchanged');await zoom('Control+=',1.1);assert.equal(await input.inputValue(),'unchanged');await page.keyboard.press('Escape');h.check('Zoom works while typing without changing text');
 for(let i=0;i<20;i++)await page.keyboard.press('Control+-');await page.waitForTimeout(300);assert.equal(await h.call('ui.zoom.get'),0.5);
 for(let i=0;i<25;i++)await page.keyboard.press('Control+=');await page.waitForTimeout(300);assert.equal(await h.call('ui.zoom.get'),2);h.check('Zoom is bounded at 50 and 200 percent');
 await zoom('Control+0',1);await zoom('Control+-',0.9);await h.close();page=await h.boot();assert.equal(await h.call('ui.zoom.get'),0.9);h.check('Zoom persists across restart');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
