import assert from 'node:assert/strict';
import test from 'node:test';
import {isTimeTableTaskPanelShortcut,isTimeTableTaskFilterShortcut,isTimeTableCarryShortcut} from '../src/timetableShortcut';

const chord={key:'[',code:'BracketLeft',ctrlKey:false,metaKey:false,shiftKey:false,altKey:true,isComposing:false,keyCode:219};

test('Alt+[ follows the physical bracket key across keyboard layouts',()=>{
 assert.ok(isTimeTableTaskPanelShortcut(chord));
 assert.ok(isTimeTableTaskPanelShortcut({...chord,key:'「'}));
 assert.ok(isTimeTableTaskPanelShortcut({...chord,code:''}));
});

test('Mac Command+[ toggles the panel without claiming Windows Command or mixed modifiers',()=>{
 const command={...chord,altKey:false,metaKey:true};
 assert.ok(isTimeTableTaskPanelShortcut(command,true));
 assert.ok(isTimeTableTaskPanelShortcut({...command,key:'「'},true));
 assert.ok(isTimeTableTaskPanelShortcut(chord,true));
 assert.equal(isTimeTableTaskPanelShortcut(command,false),false);
 for(const patch of [{altKey:true},{ctrlKey:true},{shiftKey:true},{isComposing:true},{keyCode:229},{key:']',code:'BracketRight'}])
  assert.equal(isTimeTableTaskPanelShortcut({...command,...patch},true),false,JSON.stringify(patch));
});

test('panel shortcut leaves IME, AltGr, shifted punctuation and other shortcuts alone',()=>{
 for(const patch of [{altKey:false},{ctrlKey:true},{metaKey:true},{shiftKey:true},{isComposing:true},{keyCode:229},{key:']',code:'BracketRight'},{key:'ArrowLeft',code:'ArrowLeft'}]){
  assert.equal(isTimeTableTaskPanelShortcut({...chord,...patch}),false,JSON.stringify(patch));
 }
});

test('Ctrl+Tab cycles task filters without claiming plain Tab, IME or other modifier chords',()=>{
 const cycle={...chord,key:'Tab',code:'Tab',keyCode:9,ctrlKey:true,altKey:false};
 assert.ok(isTimeTableTaskFilterShortcut(cycle));
 assert.ok(isTimeTableTaskFilterShortcut({...cycle,code:''}));
 for(const patch of [{ctrlKey:false},{metaKey:true},{altKey:true},{shiftKey:true},{isComposing:true},{keyCode:229},{key:'t',code:'KeyT'}]){
  assert.equal(isTimeTableTaskFilterShortcut({...cycle,...patch}),false,JSON.stringify(patch));
 }
});

test('Ctrl+Shift+B matches physical B and rejects IME or unrelated modifiers',()=>{
 const carry={...chord,key:'B',code:'KeyB',keyCode:66,ctrlKey:true,shiftKey:true,altKey:false};
 assert(isTimeTableCarryShortcut(carry));assert(isTimeTableCarryShortcut({...carry,key:'ㅠ'}));assert(isTimeTableCarryShortcut({...carry,ctrlKey:false,metaKey:true}));
 for(const patch of [{ctrlKey:false},{shiftKey:false},{altKey:true},{isComposing:true},{keyCode:229},{key:'n',code:'KeyN'}])assert.equal(isTimeTableCarryShortcut({...carry,...patch}),false,JSON.stringify(patch));
});
