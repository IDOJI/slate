import assert from 'node:assert/strict';
import test from 'node:test';
import {parseTaskNotes,formatTaskNotes} from '../src/subtasks';
test('legacy notes and malformed suffixes are preserved exactly',()=>{
 for(const memo of ['', '기존 메모\n\n- [ ] 직접 쓴 목록','메모\n\n<!-- slate-subtasks:v1 -->\ninvalid'])assert.equal(formatTaskNotes(parseTaskNotes(memo)),memo);
});
test('subtasks round trip titles, completion and memo without changing task schema',()=>{
 const state={memo:'메모\n끝\n',subtasks:[{id:'a',title:'몸풀기 "5분"',completed:false},{id:'b',title:'달리기 🏃',completed:true}]};
 assert.deepEqual(parseTaskNotes(formatTaskNotes(state)),state);
 const removed={...state,subtasks:[]};assert.equal(formatTaskNotes(removed),state.memo);
});
test('invalid types or duplicate identifiers do not consume user notes',()=>{
 for(const items of [[{id:'a',title:'x',completed:'false'}],[{id:'a',title:'x',completed:false},{id:'a',title:'y',completed:true}]]){
 const raw='memo\n\n<!-- slate-subtasks:v1 -->\n'+JSON.stringify(items);assert.deepEqual(parseTaskNotes(raw),{memo:raw,subtasks:[]});
 }
});
