import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test,{before,after} from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {toServerRow} from '../../src/sync.ts';
import {SyncV4} from '../../src/syncV4.ts';
const db=new PGlite(),owner='11111111-1111-4111-8111-111111111111';
before(async()=>{await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,public to anon,authenticated;insert into auth.users values('${owner}');`);for(const file of ['schema.sql','sync-v4.sql'])await db.exec(await readFile(new URL(`../../supabase/${file}`,import.meta.url),'utf8'));await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await db.exec('set role authenticated');});
after(()=>db.close());
const task=id=>({id,categoryId:'inbox',sectionId:null,title:id,notes:'original',sortKey:'a0',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'});
function device(name){
  const store={rows:new Map(),cache:new Map(),pending:[],sequence:0,online:true,loseResponse:false,failMerge:false,calls:[]};
  const idOf=(entity,id)=>`${entity}:${id}`;
  const edit=(entity,value)=>{const base=store.rows.get(idOf(entity,value.id))??null;store.pending.push({id:++store.sequence,entity,entityId:value.id,payload:structuredClone(value),baseKnown:true,base:structuredClone(base)});store.rows.set(idOf(entity,value.id),structuredClone(value));};
  const bridge=async(method,args={})=>{
    switch(method){
      case 'sync.pending':return structuredClone(store.pending);
      case 'sync.cache.get':return store.cache.get(args.key)??null;
      case 'sync.cache.set':store.cache.set(args.key,args.value);return;
      case 'sync.ack':store.pending=store.pending.filter(x=>!args.ids.includes(x.id));return;
      case 'sync.merge':if(store.failMerge)throw Error('disk unavailable');for(const change of args.changes)if(!store.pending.some(x=>x.entity===change.entity&&x.entityId===change.value.id))store.rows.set(idOf(change.entity,change.value.id),change.value);return;
      case 'sync.resolve':{
        const pending=store.pending.filter(x=>x.entity===args.entity&&x.entityId===args.entityId);assert.deepEqual(pending.map(x=>x.id),args.ids,'stale preview');
        store.pending=store.pending.filter(x=>!args.ids.includes(x.id));store.rows.set(idOf(args.entity,args.entityId),args.remote);
        if(args.choice==='local')edit(args.entity,args.candidate);store.cache.set('cursor','0');return;
      }
      default:throw Error(method);
    }
  };
  const request=async(path,body)=>{
    if(!store.online)throw Error('offline');store.calls.push({path,body});
    let result;
    if(path.endsWith('slate_apply_change_keep_both')){const b=body;result=(await db.query('select public.slate_apply_change_keep_both($1,$2,$3,$4,$5) as result',[b.p_entity,b.p_mutation_id,b.p_value,b.p_base,b.p_base_known])).rows[0].result;}
    else if(path.endsWith('slate_apply_change_v4')){const b=body;result=(await db.query('select public.slate_apply_change_v4($1,$2,$3,$4,$5) as result',[b.p_entity,b.p_mutation_id,b.p_value,b.p_base,b.p_base_known])).rows[0].result;}
    else result=(await db.query('select public.slate_pull_changes($1,$2) as result',[body.p_cursor,2])).rows[0].result;
    if(store.loseResponse){store.loseResponse=false;throw Error('lost response');}return result;
  };
  let engine=new SyncV4(bridge,request);
  return {store,edit,get:id=>store.rows.get(idOf('tasks',id)),run:(preserveBoth=false)=>engine.run(name,owner,preserveBoth),conflicts:()=>engine.conflicts(),resolve:(item,choice)=>engine.resolve(item,choice),restart:()=>{engine=new SyncV4(bridge,request);}};
}
test('Mac and Windows merge offline edits, survive restart and exchange completion/deletion',async()=>{
  const mac=device('mac'),win=device('win');mac.edit('tasks',task('roundtrip'));await mac.run();await win.run();
  mac.store.online=false;win.store.online=false;mac.edit('tasks',{...mac.get('roundtrip'),title:'Mac title'});win.edit('tasks',{...win.get('roundtrip'),notes:'Windows memo'});
  await assert.rejects(mac.run(),/offline/);assert.equal(mac.store.pending.length,1);mac.restart();mac.store.online=true;win.store.online=true;
  await mac.run();await win.run();await mac.run();assert.equal(mac.get('roundtrip').notes,'Windows memo');assert.equal(win.get('roundtrip').title,'Mac title');
  win.edit('tasks',{...win.get('roundtrip'),completedAt:'2026-10-09T01:00:00.000Z'});await win.run();await mac.run();assert.ok(mac.get('roundtrip').completedAt);
  mac.edit('tasks',{...mac.get('roundtrip'),deletedAt:'2026-10-09T02:00:00.000Z'});await mac.run();await win.run();assert.ok(win.get('roundtrip').deletedAt);assert.equal(mac.store.pending.length,0);assert.equal(win.store.pending.length,0);
  win.store.calls=[];await win.run();assert.equal(win.store.calls.length,1);assert.ok(BigInt(win.store.calls[0].body.p_cursor)>0n);
});
test('same-field conflict is durable, unrelated tasks sync, and choosing local keeps remote memo',async()=>{
  const a=device('conflictA'),b=device('conflictB');a.edit('tasks',task('client-conflict'));await a.run();await b.run();
  a.edit('tasks',{...a.get('client-conflict'),title:'A title',notes:'A memo'});b.edit('tasks',{...b.get('client-conflict'),title:'B title'});b.edit('tasks',task('unrelated'));await a.run();await b.run();
  b.restart();const conflicts=await b.conflicts();assert.equal(conflicts.length,1);assert.equal(b.store.pending.length,1);assert.equal(conflicts[0].candidate.notes,'A memo');assert.equal(b.get('client-conflict').title,'B title');
  await b.resolve(conflicts[0],'local');await b.run();await a.run();assert.equal(a.get('client-conflict').title,'B title');assert.equal(a.get('client-conflict').notes,'A memo');assert.equal((await b.conflicts()).length,0);
});
test('lost response and failed local merge retain retry state and cursor',async()=>{
  const a=device('lostA'),b=device('lostB');a.edit('tasks',task('client-lost'));a.store.loseResponse=true;await assert.rejects(a.run(),/lost response/);assert.equal(a.store.pending.length,1);await b.run();b.edit('tasks',{...b.get('client-lost'),title:'newer'});await b.run();await a.run();assert.equal(a.get('client-lost').title,'newer');
  const c=device('disk');c.store.failMerge=true;await assert.rejects(c.run(),/disk unavailable/);assert.equal(c.store.cache.get('cursor'),undefined);c.store.failMerge=false;await c.run();assert.equal(c.get('client-lost').title,'newer');
});
test('coalesced offline edits use first baseline, and stale choice cannot discard newer edits',async()=>{
  const a=device('coalesceA'),b=device('coalesceB');a.edit('tasks',task('coalesced'));await a.run();await b.run();a.edit('tasks',{...a.get('coalesced'),notes:'remote'});b.edit('tasks',{...b.get('coalesced'),title:'first'});b.edit('tasks',{...b.get('coalesced'),title:'second'});await a.run();await b.run();assert.equal(b.get('coalesced').title,'second');assert.equal(b.get('coalesced').notes,'remote');
  await a.run();a.edit('tasks',{...a.get('coalesced'),title:'A'});b.edit('tasks',{...b.get('coalesced'),title:'B'});await a.run();await b.run();const conflict=(await b.conflicts())[0];b.edit('tasks',{...b.get('coalesced'),notes:'after preview'});await assert.rejects(b.resolve(conflict,'remote'),/stale preview/);assert.equal(b.store.pending.length,2);
});
test('remote choice replays server changes that arrived after the conflict preview',async()=>{
  const a=device('previewA'),b=device('previewB');a.edit('tasks',task('preview'));await a.run();await b.run();
  a.edit('tasks',{...a.get('preview'),title:'server preview'});b.edit('tasks',{...b.get('preview'),title:'local'});await a.run();await b.run();const conflict=(await b.conflicts())[0];
  a.edit('tasks',{...a.get('preview'),title:'newer than preview'});await a.run();
  // Simulate a pull that skipped this pending row after the preview was saved.
  b.store.cache.set('cursor',a.store.cache.get('cursor'));
  await b.resolve(conflict,'remote');await b.run();assert.equal(b.get('preview').title,'newer than preview');
});

test('a keep-both upgrade pulls only changes after bootstrap, including edits from a v3 device', async () => {
  const mac = device('incremental-mac');
  const win = device('incremental-windows');
  const original = task('incremental-roundtrip');
  mac.edit('tasks', original);
  // The deployed v3 outbox has no stored baseline.
  delete mac.store.pending[0].baseKnown;
  await mac.run(true);
  await win.run(true);
  assert.equal(win.get(original.id).title, original.title);
  const cursor = mac.store.cache.get('cursor');
  const pull = async () => (await db.query(
    'select public.slate_pull_changes($1,300) as result', [cursor]
  )).rows[0].result;
  assert.deepEqual((await pull()).changes, []);
  const completed = {...win.get(original.id),completedAt:'2026-11-24T01:00:00.000Z'};
  await db.query('select public.slate_apply_change($1,$2,$3)', [
    'tasks','incremental-v3-complete',toServerRow('tasks',completed),
  ]);
  assert.deepEqual((await pull()).changes.filter(c=>c.entity==='tasks').map(c=>c.row.id), [original.id]);
  mac.restart();
  await mac.run(true);
  assert.equal(Date.parse(mac.get(original.id).completedAt), Date.parse(completed.completedAt));
  await win.run(true);
  win.edit('tasks', {...win.get(original.id),notes:'Windows edit'});
  await win.run(true);
  await mac.run(true);
  assert.equal(mac.get(original.id).notes, 'Windows edit');
  assert.equal(mac.store.pending.length + win.store.pending.length, 0);
});
