import assert from 'node:assert/strict';
import test from 'node:test';
import {clampLaneSplit,DEFAULT_LANE_SPLIT,laneBounds,laneContains,laneSplitAt,LANE_SPLIT_KEY,readLaneSplit,saveLaneSplit} from '../src/timetableLayout';

test('lane split has safe limits, a neutral default and validated persistence',()=>{
  for(const value of [NaN,Infinity,-Infinity])assert.equal(clampLaneSplit(value),0.5);
  assert.equal(clampLaneSplit(-1),0.2);assert.equal(clampLaneSplit(2),0.8);
  for(const value of [null,'','   ','not a number','Infinity'])assert.equal(readLaneSplit({getItem:()=>value}),DEFAULT_LANE_SPLIT);
  assert.equal(readLaneSplit({getItem:()=>'-4'}),0.2);assert.equal(readLaneSplit({getItem:()=>'.72'}),0.72);
  const stored=new Map<string,string>();saveLaneSplit({setItem:(key,value)=>{stored.set(key,value);}},0.37);
  assert.equal(stored.get(LANE_SPLIT_KEY),'0.37');assert.equal(readLaneSplit({getItem:key=>stored.get(key)??null}),0.37);
});
test('restricted device storage never prevents rendering or resizing',()=>{
  assert.equal(readLaneSplit({getItem:()=>{throw new Error('disabled');}}),0.5);
  assert.doesNotThrow(()=>saveLaneSplit({setItem:()=>{throw new Error('disabled');}},0.6));
});
test('pointer calculations are relative to the time grid, not the entire window',()=>{
  assert.equal(laneSplitAt(450,150,1000),0.3);assert.equal(laneSplitAt(100,150,1000),0.2);
  assert.equal(laneSplitAt(2000,150,1000),0.8);
  for(const width of [0,-1,NaN,Infinity])assert.equal(laneSplitAt(450,150,width),0.5);
});
test('calendar and task lanes cover the grid exactly at every supported split',()=>{
  for(const split of [0.2,0.33,0.5,0.72,0.8]){
    const google=laneBounds(split,true),task=laneBounds(split);
    assert.equal(google.left,0);assert.equal(google.width,task.left);assert.equal(task.left+task.width,1);
    assert.equal(laneContains(105,100,1000,split,true),true);assert.equal(laneContains(1095,100,1000,split),true);
    assert.equal(laneContains(100+1000*split+1,100,1000,split,true),false);
    assert.equal(laneContains(100+1000*split-1,100,1000,split),false);
    assert.equal(laneContains(99,100,1000,split,true),false);assert.equal(laneContains(1101,100,1000,split),false);
  }
  assert.equal(laneContains(100,100,0,0.5),false);
});
