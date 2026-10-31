import assert from 'node:assert/strict';
import test from 'node:test';
import {subtaskLinks} from '../src/subtaskLinks';
import {localDetailLight,syncDetailLight} from '../src/detailStatus';
test('HTTP links, multiple URLs and www addresses keep all editable title text',()=>{
 for(const title of ['자료 https://example.com/a?b=1&c=2 끝','https://example.com/a 와 http://example.org/b','참고 (https://example.com/wiki/A_(B)).','www.example.com/path']){
  const parts=subtaskLinks(title);assert.equal(parts.map(p=>p.text).join(''),title);assert(parts.some(p=>p.href));
 }
 assert.equal(subtaskLinks('(https://example.com/wiki/A_(B)).').find(p=>p.href)?.href,'https://example.com/wiki/A_(B)');
 assert.equal(subtaskLinks('www.example.com').find(p=>p.href)?.href,'https://www.example.com/');
});
test('invalid addresses, credentials and executable/file schemes stay plain text',()=>{
 for(const title of ['javascript:alert(1)','file:///T:/private.txt','https://','https://name:password@example.com','https://example.com\\bad','할 일 이름'])assert(!subtaskLinks(title).some(p=>p.href),title);
});
test('local and remote indicators distinguish durable success, work, errors and disconnection',()=>{
 assert.equal(localDetailLight(0,'',false),'ready');assert.equal(localDetailLight(1,'',false),'pending');assert.equal(localDetailLight(1,'failed',false),'error');assert.equal(localDetailLight(0,'',true),'inactive');
 const remote={authenticated:true,busy:false,pendingCount:0,lastError:null};assert.equal(syncDetailLight(remote),'ready');assert.equal(syncDetailLight({...remote,busy:true}),'pending');assert.equal(syncDetailLight({...remote,pendingCount:2}),'pending');assert.equal(syncDetailLight({...remote,lastError:'offline'}),'error');assert.equal(syncDetailLight({...remote,authenticated:false}),'inactive');assert.equal(syncDetailLight(null),'inactive');
});

test('memo paragraphs keep exact whitespace, punctuation and literal markup while identifying web links',()=>{
 const memo='첫 줄\n\n참고: https://example.com/query?a=1&b=2.\nwww.example.org/path\n<img src=x> 문자 그대로\n끝\n',parts=subtaskLinks(memo);
 assert.equal(parts.map(part=>part.text).join(''),memo);assert.deepEqual(parts.filter(part=>part.href).map(part=>part.href),['https://example.com/query?a=1&b=2','https://www.example.org/path']);
 const long=('Synthetic memo line\n').repeat(1500)+'https://example.com/end\n';assert.equal(subtaskLinks(long).map(part=>part.text).join(''),long);assert.equal(subtaskLinks(long).filter(part=>part.href).length,1);
});
