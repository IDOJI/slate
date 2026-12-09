import assert from 'node:assert/strict';
import test from 'node:test';
import {createCompletionDisplayPreferences,flushCompletionDisplaySettings} from '../src/completionPreferences';

function deferred<T>(){
  let resolve!:(value:T)=>void,reject!:(error:Error)=>void;
  const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
async function nextTurn(){await Promise.resolve();await Promise.resolve();await Promise.resolve();}

test('completion display loads hide by default and restores only valid device-local values',async()=>{
  for(const [saved,expected] of [[null,'hide'],['unexpected','hide'],['hide','hide'],['strike','strike']] as const){
    const calls:{method:string;args:unknown}[]=[];
    const settings=createCompletionDisplayPreferences(async<T>(method:string,args?:unknown)=>{calls.push({method,args});return saved as T;});
    assert.equal(settings.getSnapshot().completionDisplay,'hide');
    await settings.load();
    assert.equal(settings.getSnapshot().completionDisplay,expected);
    assert.deepEqual(calls,[{method:'settings.get',args:{key:'ui.completedDisplay'}}]);
    await settings.load();assert.equal(calls.length,1);
  }
});

test('a fast selection survives delayed startup read and rolls back to the durable prior value on failure',async()=>{
  const read=deferred<string|null>(),write=deferred<void>(),writes:unknown[]=[];
  const settings=createCompletionDisplayPreferences(async<T>(method:string,args?:unknown)=>{
    if(method==='settings.get')return read.promise as Promise<T>;
    writes.push(args);return write.promise as Promise<T>;
  });
  const saving=settings.setCompletionDisplay('hide');
  assert.equal(settings.getSnapshot().completionDisplay,'hide');
  await nextTurn();assert.equal(writes.length,0);
  read.resolve('strike');await settings.load();await nextTurn();
  assert.equal(settings.getSnapshot().completionDisplay,'hide');
  assert.deepEqual(writes,[{key:'ui.completedDisplay',value:'hide'}]);
  write.reject(new Error('disk unavailable'));await saving;
  assert.equal(settings.getSnapshot().completionDisplay,'strike');
  assert.match(settings.getSnapshot().error,/이전 설정.*disk unavailable/);
});

test('rapid selections write in order and an older failure cannot overwrite a newer choice',async()=>{
  const gates=[deferred<void>(),deferred<void>(),deferred<void>()],values:unknown[]=[];
  const settings=createCompletionDisplayPreferences(async<T>(method:string,args?:unknown)=>{
    if(method==='settings.get')return 'hide' as T;
    const index=values.length;values.push((args as {value:string}).value);return gates[index].promise as Promise<T>;
  });
  await settings.load();
  const first=settings.setCompletionDisplay('strike'),second=settings.setCompletionDisplay('hide'),last=settings.setCompletionDisplay('strike');
  await nextTurn();assert.deepEqual(values,['strike']);
  gates[0].reject(new Error('first failed'));await first;await nextTurn();
  assert.equal(settings.getSnapshot().completionDisplay,'strike');assert.equal(settings.getSnapshot().error,'');
  assert.deepEqual(values,['strike','hide']);
  gates[1].resolve();await second;await nextTurn();assert.deepEqual(values,['strike','hide','strike']);
  gates[2].reject(new Error('last failed'));await last;
  assert.equal(settings.getSnapshot().completionDisplay,'hide');
  assert.match(settings.getSnapshot().error,/last failed/);
});

test('close flush waits for startup and every queued completion-display write',async()=>{
  const read=deferred<string|null>(),write=deferred<void>();let writes=0,flushed=false;
  const settings=createCompletionDisplayPreferences(async<T>(method:string)=>{
    if(method==='settings.get')return read.promise as Promise<T>;
    writes++;return write.promise as Promise<T>;
  });
  const saving=settings.setCompletionDisplay('strike');
  const flush=flushCompletionDisplaySettings().then(()=>{flushed=true;});
  await nextTurn();assert.equal(flushed,false);assert.equal(writes,0);
  read.resolve('hide');await settings.load();await nextTurn();assert.equal(flushed,false);assert.equal(writes,1);
  write.resolve();await saving;await flush;
  assert.equal(flushed,true);assert.equal(settings.getSnapshot().completionDisplay,'strike');
});

test('read errors are reported and a later successful save clears the error',async()=>{
  const writes:unknown[]=[];
  const settings=createCompletionDisplayPreferences(async<T>(method:string,args?:unknown)=>{
    if(method==='settings.get')throw new Error('read failed');
    writes.push(args);return undefined as T;
  });
  await settings.load();assert.equal(settings.getSnapshot().completionDisplay,'hide');assert.match(settings.getSnapshot().error,/불러오지 못해/);
  await settings.setCompletionDisplay('strike');
  assert.deepEqual(settings.getSnapshot(),{completionDisplay:'strike',error:''});
  assert.deepEqual(writes,[{key:'ui.completedDisplay',value:'strike'}]);
});
