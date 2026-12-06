import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mapLayout,readBoard,toggleEdge,type Edge} from '../src/taskMapModel';
import type {Task} from '../src/types';

test('links reject self and indirect cycles, and a second selection removes only that link',()=>{
  const edges:Edge[]=[['a','b'],['b','c']];
  assert.equal(toggleEdge(edges,'a','a'),null);
  assert.equal(toggleEdge(edges,'c','a'),null);
  assert.deepEqual(toggleEdge(edges,'a','b'),[['b','c']]);
  assert.deepEqual(toggleEdge(edges,'a','d'),[...edges,['a','d']]);
});
test('old installations start empty, malformed snapshots are refused and moved cards keep their place',()=>{
  assert.deepEqual(readBoard(null),{edges:[],pins:{}});
  assert.throws(()=>readBoard('{"pins":{"a":{"x":null,"y":3}},"edges":[]}'));
  const pins={b:{x:44,y:78}};
  const row=(id:string)=>({id,categoryId:'one',sectionId:null}) as Task;
  const {points}=mapLayout([row('a'),row('b'),row('c')],pins,3);
  assert.deepEqual(points.get('b'),pins.b);
  assert.ok(points.get('a')!.y>pins.b.y+83);
  assert.deepEqual(mapLayout([row('b')],pins,3).points.get('b'),pins.b);
});
