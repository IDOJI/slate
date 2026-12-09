import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SidebarStatus} from '../src/SidebarStatus';
const clean={remote:null,pending:0,error:'',loading:false,uncertain:false};
const remote={authenticated:true,busy:false,pendingCount:0,lastError:null};
const render=(changes:Partial<Parameters<typeof SidebarStatus>[0]>)=>renderToStaticMarkup(createElement(SidebarStatus,{...clean,...changes}));
const state=(html:string,kind:string)=>new RegExp('data-status-kind="'+kind+'" data-state="([^"]+)"').exec(html)?.[1];
test('offline-only storage shows saved locally without falsely claiming a sync connection, including a nonempty outbox',()=>{
 const html=render({remote:{...remote,authenticated:false,pendingCount:30}});assert.equal(state(html,'sync'),'error');assert.equal(state(html,'local'),'ready');assert(html.includes('동기화 연결 안 됨'));assert(html.includes('로컬 저장됨'));assert.equal(html.replace(/<[^>]*>/g,''),'');assert.equal((html.match(/role="status"/g)||[]).length,2);
});
test('sync success, processing, errors and secure-storage blocks have distinct truthful states and accessible labels',()=>{
 assert.equal(state(render({remote}),'sync'),'ready');for(const value of [{...remote,busy:true},{...remote,pendingCount:2}])assert.equal(state(render({remote:value}),'sync'),'pending');assert.equal(state(render({}),'sync'),'pending');for(const value of [{...remote,lastError:'Synthetic failure'},{...remote,secureStorageBlocked:true}])assert.equal(state(render({remote:value}),'sync'),'error');assert(render({remote:{...remote,secureStorageBlocked:true}}).includes('동기화 일시 중지'));
});
test('local failure takes precedence over processing; unconfirmed and loading writes never appear saved',()=>{
 assert.equal(state(render({pending:1}),'local'),'pending');assert.equal(state(render({uncertain:true}),'local'),'pending');assert.equal(state(render({loading:true}),'local'),'pending');assert.equal(state(render({error:'Synthetic failure',pending:1}),'local'),'error');assert(render({error:'Synthetic failure'}).includes('저장 실패'));
});
