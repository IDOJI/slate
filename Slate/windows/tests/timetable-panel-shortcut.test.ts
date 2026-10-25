import assert from 'node:assert/strict';
import test from 'node:test';
import {isTimeTableTaskPanelShortcut} from '../src/timetableShortcut';

const chord={key:'[',code:'BracketLeft',ctrlKey:false,metaKey:false,shiftKey:false,altKey:true,isComposing:false,keyCode:219};

test('Alt+[ follows the physical bracket key across keyboard layouts',()=>{
 assert.ok(isTimeTableTaskPanelShortcut(chord));
 assert.ok(isTimeTableTaskPanelShortcut({...chord,key:'「'}));
 assert.ok(isTimeTableTaskPanelShortcut({...chord,code:''}));
});

test('panel shortcut leaves IME, AltGr, shifted punctuation and other shortcuts alone',()=>{
 for(const patch of [{altKey:false},{ctrlKey:true},{metaKey:true},{shiftKey:true},{isComposing:true},{keyCode:229},{key:']',code:'BracketRight'},{key:'ArrowLeft',code:'ArrowLeft'}]){
  assert.equal(isTimeTableTaskPanelShortcut({...chord,...patch}),false,JSON.stringify(patch));
 }
});
