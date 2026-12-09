import assert from 'node:assert/strict';
import test from 'node:test';
import {CalendarSharingClient} from '../src/calendarSharing';
import {emptyCalendarDocument,observeCalendarChanges,mergeCalendarDocuments,calendarDocumentItems,canonicalCalendarDocument,validateCalendarDocument,type CalendarDocument,type SharedCalendar} from '../src/calendarSharingModel';
import {newCalendarCode,calendarCodeKey,calendarShareId,encryptCalendarDocument,decryptCalendarDocument} from '../src/calendarSharingCrypto';
import {createSyncEngine} from '../src/sync';
const writerA='a'.repeat(32),writerB='b'.repeat(32),binding={url:'https://synthetic.supabase.co',userId:'synthetic-owner'};
const address=(name:string)=>`https://calendar.google.com/calendar/ical/${name}%40example.test/private-SYNTHETIC/basic.ics`;
async function item(name:string):Promise<SharedCalendar>{const url=address(name),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url)));return {id:'ical-'+[...digest].slice(0,12).map(v=>v.toString(16).padStart(2,'0')).join(''),source:'ical',url,name,visible:true,color:null};}
const clone=<T>(v:T):T=>structuredClone(v);
test('calendar CRDT preserves independent additions and concurrent edits to different fields',async()=>{
 const work=await item('work'),personal=await item('personal'),base=observeCalendarChanges(emptyCalendarDocument(),[],[work,personal],writerA);
 const a=observeCalendarChanges(base,[work,personal],[{...work,color:'#335577'},personal],writerA),b=observeCalendarChanges(base,[work,personal],[work,{...personal,visible:false}],writerB);
 const merged=mergeCalendarDocuments(a,b);assert.deepEqual(calendarDocumentItems(merged),[{...work,color:'#335577'},{...personal,visible:false}].sort((x,y)=>x.id.localeCompare(y.id,'en')));
 assert.equal(canonicalCalendarDocument(mergeCalendarDocuments(a,b)),canonicalCalendarDocument(mergeCalendarDocuments(b,a)));
 assert.equal(canonicalCalendarDocument(mergeCalendarDocuments(merged,a,b)),canonicalCalendarDocument(merged));
});
test('disconnect tombstones survive stale devices; explicit later reconnect and bootstrap retain unrelated calendars',async()=>{
 const a=await item('work'),b=await item('personal'),c=await item('hobby'),base=observeCalendarChanges(emptyCalendarDocument(),[],[a,b],writerA);
 const removed=observeCalendarChanges(base,[a,b],[b],writerA),stale=observeCalendarChanges(base,[a,b],[{...a,color:'#abcdef'},b],writerB),merged=mergeCalendarDocuments(removed,stale);
 assert.deepEqual(calendarDocumentItems(merged),[b]);
 const joined=observeCalendarChanges(merged,[],[a,c],writerB,true);assert.deepEqual(new Set(calendarDocumentItems(joined).map(v=>v.id)),new Set([b.id,c.id]));
 const readded=observeCalendarChanges(joined,calendarDocumentItems(joined),[...calendarDocumentItems(joined),a],writerA);assert.equal(calendarDocumentItems(readded).length,3);
});
test('same-field conflicts converge deterministically and malformed operations are rejected',async()=>{
 const a=await item('work'),base=observeCalendarChanges(emptyCalendarDocument(),[],[a],writerA),x=observeCalendarChanges(base,[a],[{...a,color:'#123456'}],writerA),y=observeCalendarChanges(base,[a],[{...a,color:'#abcdef'}],writerB);
 assert.equal(calendarDocumentItems(mergeCalendarDocuments(x,y))[0].color,'#abcdef');
 for(const mutation of [(d:CalendarDocument)=>{d.entries[a.id].color!.value='url(https://evil.test)';},(d:CalendarDocument)=>{d.entries[a.id].visible!.clock=NaN;},(d:CalendarDocument)=>{d.entries[a.id].source!.value='unknown';},(d:CalendarDocument)=>{d.entries[a.id].url!.value='http://evil.test';}]){const invalid=clone(base);mutation(invalid);assert.throws(()=>validateCalendarDocument(invalid));}
});
test('AES-GCM uses random nonces, hides private URLs and authenticates owner/project/device/context',async()=>{
 const a=await item('work'),doc=observeCalendarChanges(emptyCalendarDocument(),[],[a],writerA),code=newCalendarCode(),share=await calendarShareId(code),context={origin:binding.url,owner:binding.userId,share,device:writerA};
 assert.equal(calendarCodeKey(code).length,32);const encrypted=await encryptCalendarDocument(doc,code,context),second=await encryptCalendarDocument(doc,code,context);assert.notEqual(encrypted.iv,second.iv);assert(!JSON.stringify(encrypted).includes(a.url!));assert.deepEqual(await decryptCalendarDocument(encrypted,code,context),doc);
 for(const wrong of [{...context,owner:'other'},{...context,origin:'https://other.supabase.co'},{...context,device:writerB},{...context,share:'0'.repeat(32)}])await assert.rejects(decryptCalendarDocument(encrypted,code,wrong),/연결코드/);
 await assert.rejects(decryptCalendarDocument(encrypted,newCalendarCode(),context));const corrupt={...encrypted,data:(encrypted.data[0]==='A'?'B':'A')+encrypted.data.slice(1)};await assert.rejects(decryptCalendarDocument(corrupt,code,context));
 for(const invalid of ['','SLATE1-short','SLATE1-'+('A'.repeat(42))+'B'])assert.throws(()=>calendarCodeKey(invalid));
});
function fixtures(){
 const server=new Map<string,any>();let unavailable=false,lostAck=false,networkBody='';
 const request=async(path:string,init:RequestInit={})=>{
  if(unavailable)throw Error('Supabase 404: PGRST205');const url=new URL(path,binding.url);
  if(init.method==='POST'){const row=JSON.parse(String(init.body));networkBody=String(init.body);server.set(row.device_id,clone(row));if(lostAck){lostAck=false;throw Error('Synthetic lost response');}return [{...clone(row),encrypted:{iv:row.encrypted.iv,data:row.encrypted.data,version:row.encrypted.version}}];}
  return [...server.values()].filter(row=>'eq.'+row.share_id===url.searchParams.get('share_id')).map(clone);
 };
 const device=(id:string,initial:SharedCalendar[])=>{
  let state:any=null,current=clone(initial),applied=0;
  const call=async<T>(method:string,args:any={}):Promise<T>=>{
   if(method==='google.sharing.enable'){state??={device:id,code:args.code,document:emptyCalendarDocument(),baseline:[],bootstrap:true};return true as T;}
   if(method==='google.sharing.read')return (state?{...clone(state),current:clone(current),fingerprint:JSON.stringify(current)}:null) as T;
   if(method==='google.sharing.apply'){assert.equal(args.fingerprint,JSON.stringify(current),'native CAS before changing settings');const next=calendarDocumentItems(args.document);const changed=JSON.stringify(next)!==JSON.stringify(current);state.document=clone(args.document);state.baseline=clone(next);state.bootstrap=false;current=clone(next);applied++;return {changed} as T;}
   if(method==='google.sharing.synced')return true as T;throw Error(method);
  };
  return {client:new CalendarSharingClient(call,request,binding),get state(){return state;},get current(){return current;},set current(value){current=value;},get applied(){return applied;}};
 };
 return {server,device,get body(){return networkBody;},set unavailable(v:boolean){unavailable=v;},set lostAck(v:boolean){lostAck=v;}};
}
test('two devices pair once and automatically exchange multiple feeds, colors, visibility and disconnects',async()=>{
 const f=fixtures(),work=await item('work'),personal=await item('personal'),a=f.device(writerA,[work]),b=f.device(writerB,[personal]);
 await a.client.pair();const code=a.state.code;assert(!f.body.includes(work.url!));assert(!f.body.includes(code));await b.client.pair(code);await a.client.sync();assert.deepEqual(a.current,b.current);assert.equal(a.current.length,2);assert.equal(f.server.size,2);
 a.current=a.current.map(row=>row.id===work.id?{...row,color:'#335577'}:row);b.current=b.current.map(row=>row.id===personal.id?{...row,visible:false}:row);
 await a.client.sync();await b.client.sync();await a.client.sync();assert.deepEqual(a.current,b.current);assert.equal(a.current.find(row=>row.id===work.id)!.color,'#335577');assert.equal(a.current.find(row=>row.id===personal.id)!.visible,false);
 a.current=a.current.filter(row=>row.id!==work.id);await a.client.sync();await b.client.sync();assert.deepEqual(a.current,b.current);assert.equal(b.current.length,1);
});
test('server/table errors and a wrong code preserve local settings; lost upload acknowledgments retry without losing changes',async()=>{
 const f=fixtures(),work=await item('work'),a=f.device(writerA,[work]),b=f.device(writerB,[]);f.unavailable=true;await assert.rejects(a.client.pair(),/서버 업데이트/);assert.equal(a.state,null);assert.deepEqual(a.current,[work]);f.unavailable=false;
 await a.client.pair();await assert.rejects(b.client.pair(newCalendarCode()),/찾지 못했습니다/);assert.equal(b.state,null);
 a.current=[{...work,color:'#abcdef'}];f.lostAck=true;await assert.rejects(a.client.sync(),/재시도/);assert.equal(a.current[0].color,'#abcdef');await a.client.sync();await b.client.pair((a.state as any).code);assert.deepEqual(b.current,a.current);
 const before=clone(b.current),row=f.server.get(writerA);row.encrypted.data=(row.encrypted.data[0]==='A'?'B':'A')+row.encrypted.data.slice(1);await assert.rejects(b.client.sync(),/연결코드/);assert.deepEqual(b.current,before);
});
test('a foreign-owner response cannot modify settings or publish another account',async()=>{
 const f=fixtures(),a=f.device(writerA,[await item('work')]),b=f.device(writerB,[]);await a.client.pair();f.server.get(writerA).owner_id='other';await assert.rejects(b.client.pair(a.state.code),/계정/);assert.equal(b.state,null);
});
test('calendar sharing failure remains separate from successful task sync; task failure still allows a calendar settings attempt',async()=>{
 const saved=new Map<string,string>(),requests:string[]=[],work=await item('work'),doc=observeCalendarChanges(emptyCalendarDocument(),[],[work],writerA);let schemaFail=false;
 const call=async<T>(method:string,args:any={}):Promise<T>=>{
  if(method==='settings.get')return (saved.get(args.key)??null) as T;if(method==='settings.set'){args.value===null?saved.delete(args.key):saved.set(args.key,args.value);return true as T;}
  if(method==='metadata')return {pendingCount:0,calendarSharing:1} as T;if(method==='sync.pending')return [] as T;if(method==='sync.merge')return true as T;
  if(method==='google.sharing.status')return {supported:true,enabled:true} as T;if(method==='google.sharing.read')return {device:writerA,code:newCalendarCode(),document:doc,baseline:[work],current:[work],fingerprint:'synthetic',bootstrap:false} as T;throw Error(method);
 };
 const fetcher=async(input:any,init:any={})=>{const url=new URL(String(input));requests.push(url.pathname);let body:unknown=[];let status=200;
  if(url.pathname==='/auth/v1/token')body={access_token:'SYNTHETIC_ACCESS',refresh_token:'SYNTHETIC_REFRESH',expires_in:3600,user:{id:binding.userId}};
  else if(url.pathname.endsWith('/slate_schema_version')){body=schemaFail?{message:'synthetic failure'}:3;status=schemaFail?500:200;}
  else if(url.pathname.endsWith('/slate_calendar_devices')){body={message:'PGRST205'};status=404;}
  return new Response(JSON.stringify(body),{status});
 };
 const engine=createSyncEngine(call,fetcher);await engine.configure({url:binding.url,publishableKey:'sb_publishable_synthetic'});await engine.signIn('fixture@example.test','synthetic-password');const status=await engine.syncOnce();assert.equal(status.lastError,null);assert(status.lastSyncedAt);assert.match(status.calendarSharingError!,/서버 업데이트/);
 schemaFail=true;requests.length=0;await assert.rejects(engine.syncOnce());assert(requests.includes('/rest/v1/slate_calendar_devices'));assert.match((await engine.getStatus()).lastError!,/500/);
 const taskError=(await engine.getStatus()).lastError;await assert.rejects(engine.syncCalendarSharing(),/서버 업데이트/);assert.equal((await engine.getStatus()).lastError,taskError,'manual sharing failure preserves the existing task-sync error');
});
