import assert from 'node:assert/strict';
import test from 'node:test';
import {isSettingsShortcut} from '../src/settingsShortcut';
import {loadAppearance, saveAppearance} from '../src/appearance';
const event = {key:',', code:'Comma', metaKey:true, ctrlKey:false, altKey:false, shiftKey:false, isComposing:false};
test('Command comma and Windows Ctrl comma open settings', () => {
  assert.ok(isSettingsShortcut(event));
  assert.ok(isSettingsShortcut({...event, metaKey:false, ctrlKey:true}));
  assert.ok(isSettingsShortcut({...event, key:'ㅂ'}));
});
test('plain comma, composition and modified punctuation keep normal input', () => {
  for (const patch of [{metaKey:false}, {isComposing:true}, {altKey:true}, {shiftKey:true}, {key:'.',code:'Period'}]) {
    assert.equal(isSettingsShortcut({...event,...patch}), false);
  }
});
test('classic appearance is default and a saved theme appearance survives restart', () => {
  const values = new Map<string,string>();
  const storage = {getItem:(key:string)=>values.get(key)??null, setItem:(key:string,value:string)=>{values.set(key,value);}};
  assert.equal(loadAppearance(storage), 'classic');
  saveAppearance('theme', storage);
  assert.equal(loadAppearance(storage), 'theme');
  saveAppearance('classic', storage);
  assert.equal(loadAppearance(storage), 'classic');
});
test('blocked local preferences use a safe classic appearance', () => {
  assert.equal(loadAppearance({getItem:()=>{throw new Error('blocked');}}), 'classic');
  assert.throws(()=>saveAppearance('theme', {setItem:()=>{throw new Error('blocked');}}), /blocked/);
});
