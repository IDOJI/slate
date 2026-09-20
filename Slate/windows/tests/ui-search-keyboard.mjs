import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';
const h=await nativeHarness('search-keyboard');
try{
 const page=await h.boot();for(const name of ['StudyA','StudyB']){await page.keyboard.press('Control+n');await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill(`Task${name} #${name}`);await page.keyboard.press('Control+Enter');await h.until(d=>d.categories.some(c=>c.name===name));await page.getByRole('combobox',{name:'새 할 일 제목',exact:true}).waitFor({state:'hidden'});}
 await page.keyboard.press('Control+f');const search=page.getByRole('combobox',{name:'할 일 검색',exact:true});await search.fill('Study');const options=page.locator('#category-results-list [role=option]');assert.equal(await options.count(),2);assert.equal(await options.nth(0).getAttribute('aria-selected'),'true');h.check('First matching category is selected while search retains focus');
 await page.keyboard.press('ArrowDown');assert.equal(await options.nth(1).getAttribute('aria-selected'),'true');assert(await search.evaluate(e=>e===document.activeElement));await page.keyboard.press('ArrowUp');assert.equal(await options.nth(0).getAttribute('aria-selected'),'true');h.check('Arrow keys change category result without Tab');
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await page.getByRole('heading',{name:'StudyB',exact:true}).waitFor();h.check('Enter opens selected category');
 await page.keyboard.press('Control+f');await search.fill('StudyA');await page.keyboard.press('Enter');await page.getByRole('heading',{name:'StudyA',exact:true}).waitFor();h.check('Single match opens immediately with Enter');
 await page.keyboard.press('Control+f');await search.fill('no-match');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');assert(await search.isVisible());await page.keyboard.press('Escape');await search.waitFor({state:'hidden'});h.check('No-match and Escape are safe');
 assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
