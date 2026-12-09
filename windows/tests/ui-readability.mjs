import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('readability');
try{
 const p=await h.boot();await p.keyboard.press('Control+n');await p.getByRole('combobox',{name:'새 할 일 제목',exact:true}).fill('교재 챕터 1까지 공부하기');await p.keyboard.press('Control+Enter');await h.until(d=>d.tasks.some(t=>t.title==='교재 챕터 1까지 공부하기'));
 await p.getByRole('button',{name:'테마 설정',exact:true}).click();
 const options=p.locator('.theme-option');
 for(let i=0;i<await options.count();i++){
  await options.nth(i).click();
  const result=await p.evaluate(()=>{
   const css=getComputedStyle(document.documentElement),v=k=>css.getPropertyValue(k).trim();
   const lum=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
   const ratios=['--text','--text-secondary','--muted'].flatMap(f=>['--canvas','--surface','--sidebar','--field','--hover'].map(b=>{const a=lum(v(f)),c=lum(v(b));return (Math.max(a,c)+.05)/(Math.min(a,c)+.05);}));
   const task=getComputedStyle(document.querySelector('.task-text>span'));return {theme:document.documentElement.dataset.theme,min:Math.min(...ratios),size:task.fontSize,weight:task.fontWeight};
  });
  assert(result.min>=7,JSON.stringify(result));assert.equal(result.size,'14px');assert.equal(result.weight,'600');h.check(`${result.theme}: text contrast >=7 and readable task typography`);
 }
 await p.getByRole('button',{name:'제우스 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('light');
 await p.getByRole('button',{name:'테마 설정',exact:true}).click();await p.getByRole('button',{name:'닉스 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('dark');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
