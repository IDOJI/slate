import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeOrganizationName,organizationDestination,reorderLists,reorderPosition,sidebarLists,validateOrganizationName} from '../src/organizationModel';
import type {Category,Section} from '../src/types';
const at='2026-10-19T00:00:00Z';
const base=(id:string,sortKey='1')=>({id,sortKey,createdAt:at,updatedAt:at,deletedAt:null});
const categories:Category[]=[{...base('a'),name:'업무_기타'},{...base('b'),name:'개인'}];
const rows:Section[]=[{...base('a1','1'),categoryId:'a',name:'Alpha'},{...base('a2','2'),categoryId:'a',name:'Beta'},{...base('a3','3'),categoryId:'a',name:'Gamma'},{...base('b1','1'),categoryId:'b',name:'Alpha'},{...base('gone','4'),categoryId:'a',name:'Archived',deletedAt:at}];
test('name validation trims display but compares normalized compatibility/case forms and reserves archived names',()=>{
 assert.equal(validateOrganizationName('  연구  ',[]),'연구');
 assert.equal(normalizeOrganizationName(' ＡＢＣ  '),normalizeOrganizationName('abc'));
 assert.equal(normalizeOrganizationName('cafe\u0301'),normalizeOrganizationName('café'));
 assert.throws(()=>validateOrganizationName(' ＡLPHA ',rows),/이미/);
 assert.throws(()=>validateOrganizationName('archived',rows),/이미/);
 assert.equal(validateOrganizationName('Alpha',rows.filter(row=>row.categoryId==='a'),'a1'),'Alpha');
 assert.equal(validateOrganizationName('Alpha',rows.filter(row=>row.categoryId==='b'),'b1'),'Alpha');
});
test('name length counts Unicode code points rather than UTF-16 units; empty/oversize rejected',()=>{
 assert.equal(validateOrganizationName('😀'.repeat(80),[]),'😀'.repeat(80));
 assert.throws(()=>validateOrganizationName('😀'.repeat(81),[]),/80/);
 assert.throws(()=>validateOrganizationName('  \n ',[]),/이름/);
});
test('lists stay in their own area with preserved IDs, names, tombstones and deterministic order',()=>{
 const before=structuredClone(rows),changes=reorderLists(rows,'a3','a1','before');
 const next=rows.map(row=>changes.find(change=>change.value.id===row.id)?.value as Section??row);
 assert.deepEqual(sidebarLists(next,'a').map(row=>row.id),['a3','a1','a2']);
 assert.deepEqual(rows,before);assert.deepEqual(next[3],rows[3]);assert.deepEqual(next[4],rows[4]);
 for(const row of next){const old=rows.find(value=>value.id===row.id)!;assert.equal(row.categoryId,old.categoryId);assert.equal(row.name,old.name);assert.equal(row.createdAt,old.createdAt);}
 assert.equal(new Set(sidebarLists(next,'a').map(row=>row.sortKey)).size,3);
});
test('cross-parent, outside, self and unchanged list sorting never changes parent or creates commands',()=>{
 for(const [id,target,edge] of [['a1','b1','after'],['a1','missing','before'],['a1','a1','after'],['gone','a1','before'],['a1','a2','before']] as const)assert.deepEqual(reorderLists(rows,id,target,edge),[]);
});
test('keyboard reorder target translates preview to one committed same-parent operation',()=>{
 const ordered=sidebarLists(rows,'a');
 assert.equal(reorderPosition(ordered,'a1',0),null);
 assert.deepEqual(reorderPosition(ordered,'a1',2),{targetId:'a3',edge:'after'});
 assert.deepEqual(reorderPosition(ordered,'a3',0),{targetId:'a1',edge:'before'});
 assert.equal(reorderPosition(ordered,'missing',2),null);
 assert.deepEqual(reorderPosition(ordered,'a3',-20),{targetId:'a1',edge:'before'});
});
test('membership applies one live area/list pair; missing/deleted/mismatched destinations are rejected',()=>{
 assert.deepEqual(organizationDestination(categories,rows,'a','a1'),{categoryId:'a',sectionId:'a1'});
 assert.deepEqual(organizationDestination(categories,rows,'b',null),{categoryId:'b',sectionId:null});
 assert.throws(()=>organizationDestination(categories,rows,'a','b1'),/목록/);
 assert.throws(()=>organizationDestination(categories,rows,'a','gone'),/목록/);
 assert.throws(()=>organizationDestination(categories,rows,'missing',null),/영역/);
 assert.equal(categories[0].name,'업무_기타');
});

test('Unicode 15 full case fold and whitespace agree across Windows and shared UI',()=>{
 for(const [left,right] of [['Straße','STRASSE'],['ΟΣ','ος'],['ΟΣ','οσ'],['İ','i\u0307'],['𐐀','𐐨'],['café','cafe\u0301'],['ＡＢＣ','abc']])assert.equal(normalizeOrganizationName(left),normalizeOrganizationName(right));
 assert.notEqual(normalizeOrganizationName('I'),normalizeOrganizationName('ı'));
 assert.equal(validateOrganizationName('\u0085Name\u0085',[]),'Name');
 assert.equal(validateOrganizationName('\ufeffName\ufeff',[]),'\ufeffName\ufeff');
 assert.throws(()=>validateOrganizationName('Bad\u0007Name',[]),/제어/);
});
