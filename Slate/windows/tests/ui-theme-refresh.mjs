import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';
const h=await nativeHarness('theme-refresh');
const names=['제우스','헤라','포세이돈','아테나','아폴론','아르테미스','아프로디테','아레스','헤파이스토스','데메테르','헤르메스','디오니소스','헤라클레스','테세우스','오르페우스','헤스티아','하데스','페르세포네','프시케','메두사','프로메테우스','니케','닉스','모이라이','에로스'];
try{
 let page=await h.boot();await page.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^Time Table/}).click();await page.getByRole('button',{name:'테마 설정',exact:true}).click();assert.equal(await page.locator('.theme-option').count(),25);
 for(const name of names){const button=page.getByRole('button',{name:`${name} 테마`,exact:true});await button.click();await page.waitForFunction(label=>document.querySelector(`[aria-label="${label} 테마"]`).getAttribute('aria-pressed')==='true',name);
 const result=await page.evaluate(()=>{const css=getComputedStyle(document.documentElement),hex=css.getPropertyValue('--surface').trim(),color=getComputedStyle(document.querySelector('.timetable-now')).backgroundColor;const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const a=lum(rgb(hex)),b=lum(color.match(/\d+/g).slice(0,3).map(Number));return {contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),canvas:css.getPropertyValue('--canvas').trim().toLowerCase()};});
 assert(result.contrast>=3,`${name} current time contrast`);if(!['하데스','닉스'].includes(name))assert.equal(result.canvas,'#fbf8f2');h.check(`${name} applies with visible current time line`);
 }
 await page.getByRole('button',{name:'오르페우스 테마',exact:true}).click();await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('orpheus');await h.close();page=await h.boot();assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'orpheus');h.check('New Orpheus theme persists across restart');
 await page.getByRole('button',{name:'테마 설정',exact:true}).click();await page.getByRole('button',{name:'닉스 테마',exact:true}).click();await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('nyx');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
