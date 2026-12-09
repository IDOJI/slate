import assert from 'node:assert/strict';
import test from 'node:test';
import {timetableCategoryColors,timetableTone} from '../src/timetableColors';
import type {Category} from '../src/types';
const categories:Category[]=Array.from({length:26},(_,i)=>({id:'cat-'+i,name:'Category '+i,sortKey:String(i),createdAt:new Date(2026,0,i+1).toISOString(),updatedAt:'2026-10-12',deletedAt:null}));
test('category colors stay distinct across more than eight categories',()=>{
 const colors=timetableCategoryColors(categories,'light');
 assert.equal(new Set([...colors.values()].map(c=>c['--task-group-color'])).size,26);
});
test('rename, manual sidebar ranks, incoming order, deletion and hidden history do not recolor categories',()=>{
 const before=timetableCategoryColors(categories,'light');
 const after=timetableCategoryColors([...categories].reverse().map(c=>({...c,name:'Renamed',sortKey:'manual',deletedAt:c.id==='cat-4'?'2026-10-12':null})).concat({...categories[0],id:'slate_history_v1',createdAt:'2000-01-01'}),'light');
 for(const [id,value] of before)assert.deepEqual(after.get(id),value);
});
test('light/dark palettes preserve category hue and use readable inks for the actual surface',()=>{
 const light=timetableCategoryColors(categories,'light'),dark=timetableCategoryColors(categories,'dark');
 for(const id of light.keys()){assert.equal(light.get(id)!['--task-group-color'].split(' ')[0],dark.get(id)!['--task-group-color'].split(' ')[0]);assert.notEqual(light.get(id)!['--task-group-bg'],dark.get(id)!['--task-group-bg']);}
 assert.equal(timetableTone('#ffffff'),'light');assert.equal(timetableTone('#233C37'),'dark');assert.equal(timetableTone('rgb(22, 26, 34)'),'dark');assert.equal(timetableTone('invalid'),'light');
});

test('shared automatic or manual project colors never collapse distinct timetable pastel identities',()=>{
 const source=categories.map(category=>({...category,name:'업무_'+category.id,sortKey:'~project-auto-color-v1:blue|'+category.sortKey})),before=structuredClone(source);
 for(const tone of ['light','dark'] as const){const colors=timetableCategoryColors(source,tone);assert.equal(new Set([...colors.values()].map(value=>value['--task-group-bg'])).size,26);const manual=timetableCategoryColors(source.map(category=>({...category,sortKey:'~project-color-v1:rose|001'})),tone);for(const [id,color] of colors)assert.deepEqual(manual.get(id),color);}
 assert.deepEqual(source,before);
});
