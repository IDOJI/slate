import assert from 'node:assert/strict';
import fs from 'node:fs';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE=process.env.SLATE_UI_RELEASE||'release';const h=await nativeHarness('holidays');
try{
 const p=await h.boot();const data=JSON.parse(fs.readFileSync('src/koreanHolidays.snapshot.json','utf8'));
 await p.route('https://raw.githubusercontent.com/hyunbinseo/holidays-kr/main/public/basic.json',route=>route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}}));
 await p.getByRole('navigation',{name:'주요 화면'}).getByRole('button',{name:/^캘린더/}).click();
 await p.waitForFunction(()=>document.querySelector('.holiday-status').textContent.includes('갱신')&&!document.querySelector('.holiday-status').textContent.includes('갱신 중'));
 const goto=async(y,m)=>{for(let i=0;i<120;i++){const text=await p.locator('.calendar-toolbar>strong').innerText();const [a,b]=text.match(/\d+/g).map(Number),diff=(y-a)*12+m-b;if(!diff)return;await p.getByRole('button',{name:diff>0?'다음 달':'이전 달',exact:true}).click();}throw Error('month navigation');};
 const day=date=>p.locator('.calendar-day').filter({has:p.locator('.calendar-date-number')}).and(p.getByRole('button',{name:new RegExp(`^${date} `)}));
 await goto(2026,9);
 for(const date of ['2026-09-19','2026-09-20','2026-09-24','2026-09-25','2026-09-26'])assert((await day(date).getAttribute('class')).includes('rest-day'));
 assert(!(await day('2026-09-23').getAttribute('class')).includes('rest-day'));assert.equal(await day('2026-09-25').locator('.calendar-holiday-name').innerText(),'추석');h.check('Saturday Sunday and Chuseok shaded; ordinary weekday unchanged');
 await day('2026-09-25').click();assert.equal(await day('2026-09-25').getAttribute('aria-pressed'),'true');await day('2026-09-25').dblclick();await p.getByRole('button',{name:'캘린더로 돌아가기'}).click();h.check('Holiday selection and double-click timetable return remain functional');
 await goto(2026,10);assert((await day('2026-10-05').innerText()).includes('대체공휴일'));h.check('Substitute holiday name shown');
 await p.unroute('https://raw.githubusercontent.com/hyunbinseo/holidays-kr/main/public/basic.json');await p.route('https://raw.githubusercontent.com/hyunbinseo/holidays-kr/main/public/basic.json',route=>route.abort());await p.getByRole('button',{name:'공휴일 새로고침'}).click();await p.getByText('공휴일 갱신 실패 · 저장된 자료 표시',{exact:true}).waitFor();assert((await day('2026-10-05').getAttribute('class')).includes('rest-day'));h.check('Network failure retains cached holidays and reports stale data');
 await h.screenshot('light');await p.getByRole('button',{name:'테마 설정',exact:true}).click();await p.getByRole('button',{name:'닉스 테마',exact:true}).click();await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await h.screenshot('dark');
 const colors=await day('2026-10-05').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,text:getComputedStyle(el.querySelector('.calendar-holiday-name')).color}));assert.notEqual(colors.bg,colors.text);h.check('Dark theme holiday label and tint remain distinct');
 await goto(2028,1);await p.getByText('2028년 공휴일 자료 미제공 · 주말만 표시',{exact:true}).waitFor();h.check('Unsupported year is explicitly marked');assert.deepEqual(h.errors,[]);await h.close();await h.report();
}catch(e){await h.report(e);try{await h.close();}catch{}throw e;}
