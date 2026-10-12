import test from 'node:test';
import assert from 'node:assert/strict';
import {GoogleSync,type CalendarCall} from '../src/googleSync';
import {googleCreatePayload,googleDeletePayload,type GoogleCreate} from '../src/googleCalendar';
const bounds={timeMin:'2026-10-09T00:00:00Z',timeMax:'2026-10-10T00:00:00Z'};
function fixture(responses:unknown[]){const calls:{method:string;args:any}[]=[];const call:CalendarCall=async<T>(method:string,args?:unknown)=>{calls.push({method,args});const value=responses.shift();if(value instanceof Error)throw value;if(!value)throw new Error('Unexpected request');return value as T;};return {call,calls};}
test('delta uses all pages, no forbidden range parameters and skips unchanged projections',async()=>{
 const sync=new GoogleSync(),f=fixture([{items:[],nextPageToken:'p2'},{items:[{id:'a'}],nextSyncToken:'one'},{items:[{id:'a',title:'first'}]},{items:[],nextSyncToken:'two'}]);
 const first=await sync.read(f.call,'account','cal','2026-10-09',bounds);const next=await sync.read(f.call,'account','cal','2026-10-09',bounds);
 assert.deepEqual(next.items,first.items);assert.equal(f.calls.length,4);assert.equal(f.calls[1].args.pageToken,'p2');assert.equal(f.calls[3].args.syncToken,'one');for(const c of f.calls.filter(x=>x.method==='google.changes'))assert.deepEqual(Object.keys(c.args).sort(),['calendarId','pageToken','syncToken']);
});
test('deleted events refresh the projection; HTTP410 fully restarts feed',async()=>{
 const sync=new GoogleSync(),f=fixture([{items:[],nextSyncToken:'one'},{items:[{id:'a'}]},{reset:true},{items:[],nextSyncToken:'two'},{items:[]},{items:[{id:'b',status:'cancelled'}],nextSyncToken:'three'},{items:[]}]);
 await sync.read(f.call,'a','cal','d',bounds);assert.deepEqual((await sync.read(f.call,'a','cal','d',bounds)).items,[]);assert.equal(f.calls[3].args.syncToken,'');await sync.read(f.call,'a','cal','d',bounds);assert.equal(f.calls.at(-1)?.method,'google.events');
});
test('failed projection does not advance the checkpoint; failure is retryable',async()=>{
 const sync=new GoogleSync(),f=fixture([{items:[],nextSyncToken:'one'},{items:[{id:'old'}]},{items:[{id:'new'}],nextSyncToken:'two'},new Error('offline'),{items:[{id:'new'}],nextSyncToken:'three'},{items:[{id:'new'}]}]);
 await sync.read(f.call,'a','cal','d',bounds);await assert.rejects(sync.read(f.call,'a','cal','d',bounds),/offline/);assert.deepEqual((await sync.read(f.call,'a','cal','d',bounds)).items,[{id:'new'}]);assert.equal(f.calls[4].args.syncToken,'one');
});
test('calendar/account/date changes and forced refresh cannot reuse the wrong display',async()=>{
 const sync=new GoogleSync(),f=fixture(Array.from({length:5},(_,i)=>[{items:[],nextSyncToken:String(i)},{items:[{id:i}]}]).flat());
 await sync.read(f.call,'a','cal','d',bounds);await sync.read(f.call,'b','cal','d',bounds);await sync.read(f.call,'b','other','d',bounds);await sync.read(f.call,'b','other','next',bounds);await sync.read(f.call,'b','other','next',bounds,true);assert.equal(f.calls.filter(c=>c.method==='google.events').length,5);assert.equal(f.calls[2].args.syncToken,'');assert.equal(f.calls[4].args.syncToken,'');
});
test('broken paging/missing checkpoint cannot silently commit an incomplete feed',async()=>{
 for(const replies of [[{items:[],nextPageToken:'x'},{items:[],nextPageToken:'x'}],[{items:[]}],[{reset:true}]]){const sync=new GoogleSync(),f=fixture(replies);await assert.rejects(sync.read(f.call,'a','cal','d',bounds));}
});
test('disconnect invalidates in-flight work and does not resurrect the cache',async()=>{
 const sync=new GoogleSync();let resolve!:(value:any)=>void;const pending=new Promise(r=>resolve=r);const call:CalendarCall=async<T>()=>await pending as T;
 const work=sync.read(call,'a','cal','d',bounds);await new Promise(r=>setTimeout(r,0));sync.clear();resolve({items:[],nextSyncToken:'old'});await assert.rejects(work,/연결/);
 const f=fixture([{items:[],nextSyncToken:'new'},{items:[]}]);await sync.read(f.call,'a','cal','d',bounds);assert.equal(f.calls[0].args.syncToken,'');
});
test('all-day create is date-only with exclusive end and ordinary delete requires etag',()=>{
 const draft:GoogleCreate={requestId:'uuid',calendarId:'c',title:' New ',notes:'memo',date:'2026-12-31',allDay:true,start:'09:00',end:'10:00'};
 assert.deepEqual(googleCreatePayload(draft),{requestId:'uuid',calendarId:'c',title:'New',notes:'memo',startDate:'2026-12-31',endDate:'2027-01-01'});
 assert.throws(()=>googleCreatePayload({...draft,allDay:false,end:'08:00'}));assert.throws(()=>googleCreatePayload({...draft,date:'2026-02-30'}));
 const event={id:'c:e',googleId:'e',calendarId:'c',etag:'v1',editable:true,title:'x',notes:'',htmlLink:'',scheduledDate:draft.date,startMinute:0,endMinute:1440};
 assert.deepEqual(googleDeletePayload(event),{calendarId:'c',eventId:'e',etag:'v1'});for(const patch of [{recurring:true},{etag:undefined},{editable:false}])assert.throws(()=>googleDeletePayload({...event,...patch}));
});
