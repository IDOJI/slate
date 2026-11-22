import assert from 'node:assert/strict';
import test from 'node:test';
import {NAVIGATION_ORDER_KEY,normalizeNavigationOrder,loadNavigationOrder,moveNavigationItem,navigationShortcutIndex,navigationShortcutLabel} from '../src/navigationOrder';
const ids=['timetable','inbox','today','calendar','tags','search'];
const key={key:'1',code:'Digit1',ctrlKey:true,metaKey:false,altKey:false,shiftKey:false,isComposing:false};
test('saved navigation order discards unknown/duplicate IDs and appends newly available destinations without mutating input',()=>{
 const saved=['search','unknown','calendar','search',null,1],before=structuredClone(saved);assert.deepEqual(normalizeNavigationOrder(saved,ids),['search','calendar','timetable','inbox','today','tags']);assert.deepEqual(saved,before);for(const invalid of [null,{},'timetable',true])assert.deepEqual(normalizeNavigationOrder(invalid,ids),ids);
});
test('order preferences restore exactly, recover from malformed/blocked storage, and never read task data',()=>{
 const storage={getItem:(name:string)=>{assert.equal(name,NAVIGATION_ORDER_KEY);return '["calendar","today"]';}};assert.deepEqual(loadNavigationOrder(ids,storage),['calendar','today','timetable','inbox','tags','search']);assert.deepEqual(loadNavigationOrder(ids,{getItem:()=>'{broken'}),ids);assert.deepEqual(loadNavigationOrder(ids,{getItem:()=>{throw Error('blocked');}}),ids);
});
test('the new study tab appears beside the timetable while saved tab placements stay intact',()=>{
 const available=['timetable','study','inbox','today','tags','search'];
 assert.deepEqual(normalizeNavigationOrder(null,available),available);
 assert.deepEqual(normalizeNavigationOrder(['inbox','timetable','search','today','tags'],available),['inbox','timetable','study','search','today','tags']);
 const custom=['tags','study','today','timetable','inbox','search'];
 assert.deepEqual(normalizeNavigationOrder(custom,available),custom);
});
test('moving tabs before/after across action boundaries preserves every unique destination and supports no-ops',()=>{
 const before=[...ids];assert.deepEqual(moveNavigationItem(ids,'search','timetable','before'),['search','timetable','inbox','today','calendar','tags']);assert.deepEqual(moveNavigationItem(ids,'timetable','search','after'),['inbox','today','calendar','tags','search','timetable']);for(const [from,to] of [['today','today'],['unknown','today'],['today','unknown']])assert.deepEqual(moveNavigationItem(ids,from,to,'before'),ids);assert.deepEqual(ids,before);
});
test('number shortcuts target physical positions, including numpad and the tenth through twelfth slots without consuming shifted zero',()=>{
 for(let n=1;n<=9;n++){assert.equal(navigationShortcutIndex({...key,key:String(n),code:'Digit'+n}),n-1);assert.equal(navigationShortcutIndex({...key,key:String(n),code:'Numpad'+n}),n-1);}assert.equal(navigationShortcutIndex({...key,key:'0',code:'Digit0'}),9);assert.equal(navigationShortcutIndex({...key,key:'!',shiftKey:true}),10);assert.equal(navigationShortcutIndex({...key,key:'@',code:'Digit2',shiftKey:true}),11);assert.equal(navigationShortcutIndex({...key,key:'0',code:'Digit0',shiftKey:true}),null);assert.equal(navigationShortcutIndex({...key,ctrlKey:false,metaKey:true}),0);
 for(const patch of [{ctrlKey:false},{altKey:true},{isComposing:true},{shiftKey:true,key:'3',code:'Digit3'},{key:'a',code:'KeyA'}])assert.equal(navigationShortcutIndex({...key,...patch}),null);
});
test('displayed shortcuts follow the reordered position rather than a fixed screen ID',()=>{
 const order=moveNavigationItem(ids,'calendar','timetable','before');assert.equal(order[navigationShortcutIndex(key)!],'calendar');assert.equal(navigationShortcutLabel(0),'Ctrl+1');assert.equal(navigationShortcutLabel(8),'Ctrl+9');assert.equal(navigationShortcutLabel(9),'Ctrl+0');assert.equal(navigationShortcutLabel(10,'Meta'),'Meta+Shift+1');assert.equal(navigationShortcutLabel(11,'Meta'),'Meta+Shift+2');
});
