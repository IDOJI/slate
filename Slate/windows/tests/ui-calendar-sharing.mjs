import assert from 'node:assert/strict';
import {nativeHarness} from './native-ui-harness.mjs';
process.env.SLATE_UI_RELEASE??='release-v0.6.166';
const h=await nativeHarness('calendar-sharing');let p;
const card=()=>p.getByRole('region',{name:'기기 간 캘린더 공유',exact:true});
const ready=()=>p.waitForFunction(()=>document.querySelector('.google-sharing-card')?.getAttribute('aria-busy')==='false');
try{
 p=await h.boot();const before=await h.snapshot(),pending=(await h.call('metadata')).pendingCount;
 await p.evaluate(()=>{
  window.shareFixture={ready:false,rows:[],uploads:[],events:0,unknown:[],device:'b'.repeat(32),owner:'11111111-1111-4111-8111-111111111111'};
  const realFetch=window.fetch;
  window.fetch=async(input,init={})=>{
   const url=new URL(typeof input==='string'?input:input.url,location.href),f=window.shareFixture;if(url.origin!=='https://synthetic.supabase.co')return realFetch(input,init);
   let body=[],status=200;
   if(url.pathname==='/auth/v1/token')body={access_token:'SYNTHETIC_ACCESS',refresh_token:'SYNTHETIC_REFRESH',expires_in:3600,user:{id:f.owner,email:'fixture@example.test'}};
   else if(url.pathname.endsWith('/slate_schema_version'))body=3;
   else if(url.pathname.endsWith('/slate_calendar_devices')){
    if(!f.ready){body={message:'PGRST205'};status=404;}
    else if(init.method==='POST'){const row=JSON.parse(init.body);f.uploads.push(row);f.rows=f.rows.filter(old=>old.device_id!==row.device_id);f.rows.push(row);body=[{...row,encrypted:{iv:row.encrypted.iv,data:row.encrypted.data,version:1}}];}
    else body=f.rows.filter(row=>'eq.'+row.share_id===url.searchParams.get('share_id'));
   }else if(!/^\/rest\/v1\/(categories|sections|tasks)$/.test(url.pathname)){f.unknown.push(url.pathname);status=500;}
   return new Response(JSON.stringify(body),{status});
  };
  window.__SLATE_TEST_BRIDGE__=async(method,args={})=>{
   if(method==='google.events'){window.shareFixture.events++;const local=new Date(args.timeMin),day=[local.getFullYear(),String(local.getMonth()+1).padStart(2,'0'),String(local.getDate()).padStart(2,'0')].join('');return {ics:`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Synthetic//EN\r\nBEGIN:VEVENT\r\nUID:${args.calendarId}\r\nDTSTART:${day}T090000\r\nDTEND:${day}T100000\r\nSUMMARY:공유 합성 일정\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`};}
   return window.testBridge(method,args);
  };
  window.decodeShared=async(row,code)=>{
   const raw=atob(code.slice(7).replaceAll('-','+').replaceAll('_','/')),key=await crypto.subtle.importKey('raw',Uint8Array.from(raw,c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
   const bytes=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)),aad=new TextEncoder().encode(JSON.stringify(['Slate.CalendarSharing.v1','https://synthetic.supabase.co',row.owner_id,row.share_id,row.device_id]));
   return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(row.encrypted.iv),additionalData:aad,tagLength:128},key,bytes(row.encrypted.data))));
  };
 });
 await p.route('https://synthetic.supabase.co/**',async route=>{const request=route.request();const response=await p.evaluate(async({url,method,body})=>{const result=await window.fetch(url,{method,...(body?{body}:{})});return {status:result.status,body:await result.text()};},{url:request.url(),method:request.method(),body:request.postData()});await route.fulfill({status:response.status,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'apikey,authorization,content-type,prefer'},body:response.body});});
 await p.getByRole('button',{name:'설정',exact:true}).click();await p.getByRole('tab',{name:'캘린더',exact:true}).click();await card().getByText('먼저 설정 → 동기화에서 같은 Slate 계정으로 로그인해 주세요.',{exact:true}).waitFor();assert.equal(await card().getByRole('button',{name:'이 기기에서 공유 시작',exact:true}).count(),0);
 h.check('Sharing begins disabled and asks for a Slate sync login without requesting any real calendar data');
 await p.getByRole('tab',{name:'동기화',exact:true}).click();await p.getByRole('textbox',{name:'Supabase URL',exact:true}).fill('https://synthetic.supabase.co');await p.getByRole('textbox',{name:'Supabase 공개 키',exact:true}).fill('sb_publishable_synthetic');await p.getByRole('textbox',{name:'이메일',exact:true}).fill('fixture@example.test');await p.getByLabel('비밀번호',{exact:true}).fill('synthetic-password');await p.getByRole('button',{name:'로그인',exact:true}).click();await p.getByText('fixture@example.test 계정으로 연결됨',{exact:false}).waitFor();
 await p.getByRole('tab',{name:'캘린더',exact:true}).click();await card().getByRole('button',{name:'이 기기에서 공유 시작',exact:true}).click();await card().getByRole('alert').filter({hasText:'동기화 서버 업데이트가 필요합니다.'}).waitFor();await ready();assert.equal((await h.call('google.sharing.status')).paired,false);assert.deepEqual(await h.snapshot(),before);
 h.check('An unprepared sharing table shows a targeted setup message without changing calendars, tasks or pairing state');
 await p.evaluate(()=>window.shareFixture.ready=true);await card().getByRole('button',{name:'이 기기에서 공유 시작',exact:true}).click();await card().getByRole('status').filter({hasText:'캘린더 공유를 켰습니다.'}).waitFor();await ready();const code=await card().getByLabel('다른 기기용 연결코드',{exact:true}).inputValue();assert.match(code,/^SLATE1-/);assert.equal(await card().getByLabel('다른 기기용 연결코드',{exact:true}).getAttribute('type'),'password');assert.equal((await h.call('google.sharing.status')).enabled,true);
 await p.evaluate(async code=>{
  const f=window.shareFixture,share=f.rows[0].share_id,entries={},ids=[];let clock=0;
  for(const [name,visible,color] of [['공유 업무',true,'#335577'],['공유 개인',false,'#abcdef']]){
   const url=`https://calendar.google.com/calendar/ical/${visible?'work':'personal'}%40example.test/private-SYNTHETIC/basic.ics`,hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url))),id='ical-'+[...hash].slice(0,12).map(v=>v.toString(16).padStart(2,'0')).join('');ids.push(id);entries[id]=Object.fromEntries(Object.entries({present:true,source:'ical',url,name,visible,color}).map(([key,value])=>[key,{clock:++clock,writer:f.device,value}]));
  }
  const raw=atob(code.slice(7).replaceAll('-','+').replaceAll('_','/')),key=await crypto.subtle.importKey('raw',Uint8Array.from(raw,c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt']),iv=crypto.getRandomValues(new Uint8Array(12)),aad=new TextEncoder().encode(JSON.stringify(['Slate.CalendarSharing.v1','https://synthetic.supabase.co',f.owner,share,f.device]));
  const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,new TextEncoder().encode(JSON.stringify({version:1,entries})))),b64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  f.rows.push({owner_id:f.owner,share_id:share,device_id:f.device,encrypted:{version:1,iv:b64(iv),data:b64(data)}});f.ids=ids;
 },code);
 await card().getByRole('button',{name:'설정 지금 동기화',exact:true}).click();await ready();await p.locator('.google-calendar-row').filter({hasText:'공유 업무'}).waitFor();assert.equal(await p.locator('.google-calendar-row').count(),2);assert(await p.locator('.google-calendar-row').filter({hasText:'공유 업무'}).getByRole('checkbox').isChecked());assert(!await p.locator('.google-calendar-row').filter({hasText:'공유 개인'}).getByRole('checkbox').isChecked());assert.equal(await p.getByLabel('공유 업무 표시 색상',{exact:true}).inputValue(),'#335577');
 h.check('One connection code enables sharing; a second encrypted device imports multiple source URLs, visibility and colors through the real native adapter');
 for(const key of ['google.sharing.private','google.sharing.anything'])await assert.rejects(h.call('settings.get',{key}),/보안 정보/);const publicStatus=await h.call('google.sharing.status');assert(!JSON.stringify(publicStatus).includes(code));assert(!JSON.stringify(publicStatus).includes('private-SYNTHETIC'));
 await p.getByLabel('공유 업무 표시 색상',{exact:true}).evaluate(el=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'#112233');el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});await p.waitForFunction(()=>document.querySelector('.google-calendar-settings')?.getAttribute('aria-busy')==='false');await card().getByRole('button',{name:'설정 지금 동기화',exact:true}).click();await ready();
 const sent=await p.evaluate(async code=>{const f=window.shareFixture,own=f.rows.find(row=>row.device_id!==f.device);return {document:await window.decodeShared(own,code),serialized:JSON.stringify(f.uploads),id:f.ids[0]};},code);assert.equal(sent.document.entries[sent.id].color.value,'#112233');assert(!sent.serialized.includes('private-SYNTHETIC'));assert(!sent.serialized.includes(code));assert(!sent.serialized.includes('BEGIN:VCALENDAR'));assert(!sent.serialized.includes('SYNTHETIC_ACCESS'));
 h.check('Local color changes round-trip as authenticated ciphertext; generic bridge reads cannot expose pairing secrets or private source URLs');
 await card().getByRole('button',{name:'이 기기에서 공유 중지',exact:true}).click();await card().getByRole('button',{name:'이 기기에서 공유 재개',exact:true}).waitFor();assert.equal((await h.call('google.sharing.status')).enabled,false);assert.equal(await p.locator('.google-calendar-row').count(),2);await card().getByRole('button',{name:'이 기기에서 공유 재개',exact:true}).click();await card().getByRole('button',{name:'이 기기에서 공유 중지',exact:true}).waitFor();await ready();assert.equal((await h.call('google.sharing.status')).enabled,true);
 h.check('Pause and resume are local, retain all connections and reuse the saved key and causal history');
 await card().scrollIntoViewIfNeeded();await h.screenshot('calendar-sharing-light');await p.getByRole('button',{name:'설정 닫기',exact:true}).click();await p.locator('[data-global-action=timetable]').click();await p.locator('.google-block').filter({hasText:'공유 합성 일정'}).waitFor();assert.equal(await p.locator('.google-block').count(),1);assert.deepEqual(await h.snapshot(),before);assert.equal((await h.call('metadata')).pendingCount,pending);assert.deepEqual(await p.evaluate(()=>window.shareFixture.unknown),[]);assert.deepEqual(h.errors,[]);
 h.check('The live timetable reloads shared display choices and colors while task data, outbox and existing read-only behavior stay unchanged');
 await h.close();await h.report();
}catch(error){try{await h.screenshot('failure');}catch{}await h.report(error);try{await h.close();}catch{}throw error;}
