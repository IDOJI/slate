import assert from 'node:assert/strict';
import test from 'node:test';
import {SyncV4} from '../src/syncV4';
import {toServerRow,type Bridge} from '../src/sync';
import type {Task} from '../src/types';
const value:Task={id:'task',categoryId:'inbox',sectionId:null,title:'kept locally',notes:'',sortKey:'a0',scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z'};
for(const fault of ['wrong ID','wrong owner','missing flag','partial schedule'])test(`v4 rejects ${fault} before acknowledging local changes`,async()=>{
  const row:Record<string,unknown>={...toServerRow('tasks',value),owner_id:'owner'};
  if(fault==='wrong ID')row.id='another';if(fault==='wrong owner')row.owner_id='another';if(fault==='missing flag')delete row.dday_enabled;if(fault==='partial schedule')delete row.scheduled_start_minute;
  let acknowledged=false;
  const call:Bridge=async<T>(method:string)=>{if(method==='sync.pending')return [{id:1,entity:'tasks',entityId:'task',payload:value,baseKnown:true,base:null}] as T;if(method==='sync.cache.get')return null as T;if(method==='sync.ack')acknowledged=true;throw Error('unexpected '+method);};
  const engine=new SyncV4(call,async()=>({applied:true,row}));await assert.rejects(engine.run('installation','owner'));assert.equal(acknowledged,false);
});
