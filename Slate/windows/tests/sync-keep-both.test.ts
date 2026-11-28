import assert from 'node:assert/strict';
import test from 'node:test';
import {SyncEngine, toServerRow, fromServerRow, type Bridge} from '../src/sync';
import {SyncV4} from '../src/syncV4';
import {hideSyncConflictCopies} from '../src/syncKeepBoth';
import type {Task,Change} from '../src/types';
const owner='11111111-1111-4111-8111-111111111111';
const stamp='2026-11-01T00:00:00.000Z',newStamp='2026-11-03T00:00:00.000Z';
const local:Task={id:'source',categoryId:'inbox',sectionId:null,title:'Local',notes:'Exact local memo\n<!-- checklist -->',sortKey:'a0',scheduledDate:'2026-11-08',scheduledStartMinute:600,scheduledEndMinute:660,deadlineDate:'2026-11-09',ddayEnabled:true,completedAt:stamp,deletedAt:stamp,createdAt:stamp,updatedAt:newStamp};
const remote={...local,title:'Server',notes:'Server memo',scheduledDate:'2026-11-09',deletedAt:null,updatedAt:newStamp};
function fixture(fail=false,support=true,fault?:'owner'|'dday'|'time'){
  const settings=new Map<string,string>([['sync.config',JSON.stringify({url:'https://test.supabase.co',publishableKey:'sb_publishable_test'})],['sync.binding',JSON.stringify({url:'https://test.supabase.co',userId:owner})],['sync.installation',JSON.stringify('test-device')],['sync.lastSyncedAt',JSON.stringify(stamp)],['sync.session',JSON.stringify({access_token:'synthetic',refresh_token:'synthetic',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:owner}})]]);
  let pending=[{id:1,entity:'tasks' as const,entityId:'source',payload:local}],sequence=1;
  const rows=new Map<string,Task>([['source',local]]),server=new Map<string,Task>([['source',remote]]),archives:any[]=[],writes:any[]=[];
  const call:Bridge=async<T>(method:string,args:any={})=>{
    let result:unknown;
    if(method==='settings.get')result=settings.get(args.key)??null;
    else if(method==='settings.set')settings.set(args.key,args.value);
    else if(method==='metadata')result={pendingCount:pending.length,syncProtocol:3,keepBoth:support?1:undefined};
    else if(method==='sync.pending')result=structuredClone(pending);
    else if(method==='sync.keepBoth'){
      if(fail)throw Error('disk unavailable');
      for(const item of args.conflicts){assert.deepEqual(item.ids,pending.filter(p=>p.entityId===item.local.id).map(p=>p.id));archives.push(structuredClone(item));const copy={...item.local,id:item.copyId,title:item.local.title+' (충돌 사본)'};rows.set(item.remote.id,item.remote);rows.set(copy.id,copy);pending=pending.filter(p=>!item.ids.includes(p.id));pending.push({id:++sequence,entity:'tasks',entityId:copy.id,payload:copy});}
    }
    else if(method==='sync.ack')pending=pending.filter(p=>!args.ids.includes(p.id));
    else if(method==='sync.merge')for(const change of args.changes as Change[])if(change.entity==='tasks'&&!pending.some(p=>p.entityId===change.value.id))rows.set(change.value.id,change.value as Task);
    else throw Error('unexpected '+method);
    return result as T;
  };
  const fetcher:typeof fetch=async(input,init={})=>{
    const url=new URL(String(input));let value:unknown;
    if(url.pathname.endsWith('slate_schema_version'))value=3;
    else if(url.pathname.endsWith('slate_apply_change')){const request=JSON.parse(String(init.body));writes.push(request);const row=fromServerRow('tasks',request.p_value).value as Task;server.set(row.id,row);value={applied:true,row:{...toServerRow('tasks',row),owner_id:owner}};}
    else {const entity=url.pathname.split('/').at(-1);const after=url.searchParams.get('id')?.slice(3)??'';value=entity==='tasks'?[...server.values()].filter(r=>r.id>after).sort((a,b)=>a.id<b.id?-1:1).map(r=>({...toServerRow('tasks',r),owner_id:owner})):[];}
    if(Array.isArray(value)&&url.pathname.endsWith('/tasks')&&value.length){if(fault==='owner')value[0].owner_id='other';if(fault==='dday')delete value[0].dday_enabled;if(fault==='time')delete value[0].scheduled_end_minute;}
    return new Response(JSON.stringify(value),{status:200});
  };
  return {engine:new SyncEngine(call,fetcher),call,fetcher,server,rows,archives,writes,pending:()=>pending};
}
test('v3 fails closed even on a host capable of creating automatic copies',async()=>{
  const f=fixture();
  for(const engine of [f.engine,new SyncEngine(f.call,f.fetcher)])await assert.rejects(engine.syncOnce(),/충돌 해결/);
  assert.deepEqual(f.pending().map(item=>item.payload),[local]);
  assert.deepEqual(f.server.get('source'),remote);
  assert.equal(f.server.size,1);
  assert.equal(f.archives.length,0);
  assert.equal(f.writes.length,0);
});
test('older hosts retain their fail-closed guard',async()=>{const f=fixture(false,false);await assert.rejects(f.engine.syncOnce(),/충돌 해결/);assert.equal(f.pending().length,1);assert.equal(f.archives.length,0);assert.equal(f.writes.length,0);});
test('v4 retries original and already copied tasks without creating another task or retiring their edits',async()=>{
  const copyId='conflict_'+'a'.repeat(32);
  const copy={...local,id:copyId,title:'Local (충돌 사본)'};
  const cache=new Map<string,string>();
  const calls:string[]=[];
  const pending=[local,copy].map((payload,i)=>({id:i+1,entity:'tasks',entityId:payload.id,payload,baseKnown:true,base:null}));
  const call:Bridge=async<T>(method:string,args:any={})=>{
    calls.push(method);
    if(method==='sync.pending')return structuredClone(pending) as T;
    if(method==='sync.cache.get')return (cache.get(args.key)??null) as T;
    if(method==='sync.cache.set'){cache.set(args.key,args.value);return undefined as T;}
    throw Error(method);
  };
  const engine=()=>new SyncV4(call,async(path,body)=>{
    if(path.endsWith('slate_pull_changes'))return {cursor:'0',has_more:false,changes:[]};
    assert.ok(path.endsWith('/slate_apply_change_v4'));
    const {id}= (body as {p_value:{id:string}}).p_value;
    return {conflict:true,row:{...toServerRow('tasks',{...remote,id}),owner_id:owner},candidate:{...toServerRow('tasks',{...remote,id,title:local.title}),owner_id:owner},fields:['title']};
  });
  await engine().run('installation',owner);
  const reopened=engine();
  await reopened.run('installation',owner);
  const conflicts=await reopened.conflicts();
  assert.deepEqual(conflicts.map(item=>item.local),[local,copy]);
  assert.deepEqual(conflicts.map(item=>(item.remote as Task).title),[remote.title,remote.title]);
  assert.equal(calls.filter(method=>method==='sync.keepBoth'||method==='sync.ack').length,0);
});

test('legacy copy visibility uses generated IDs and never mutates the saved rows',()=>{
  const copy={...local,id:'conflict_'+'b'.repeat(32),title:'Manually edited copy'};
  const ordinary={...remote,title:'Ordinary task (충돌 사본)'};
  const data={categories:[],sections:[],tasks:[ordinary,copy]};
  assert.deepEqual(hideSyncConflictCopies(data).tasks,[ordinary]);
  assert.deepEqual(data.tasks,[ordinary,copy]);
});

test('v3 settings never request unsupported v4 conflict-cache methods',async()=>{const f=fixture();assert.deepEqual(await f.engine.getConflicts(),[]);assert.equal(f.pending().length,1);});

for(const fault of ['owner','dday','time'] as const)test(`invalid ${fault} preflight cannot retire originals or create copies`,async()=>{const f=fixture(false,true,fault);await assert.rejects(f.engine.syncOnce());assert.equal(f.archives.length,0);assert.equal(f.pending().length,1);assert.equal(f.writes.length,0);});
