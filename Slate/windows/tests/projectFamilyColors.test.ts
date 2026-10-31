import assert from 'node:assert/strict';
import test from 'node:test';
import {autoColorProject,planProjectFamilyColors,projectColor,projectColorMode,projectFamilyColor,projectOrderKey,setProjectColor,setProjectLegacy,isLegacyProject} from '../src/projectLifecycle';
import {reorderCategories,resetCategoryOrder,sidebarCategories,CATEGORY_MANUAL_PREFIX} from '../src/categoryOrder';
import {describeOperation} from '../src/operationModel';
import {timetableCategoryColors} from '../src/timetableColors';
import type {Category,Snapshot,Change} from '../src/types';
const at='2026-10-23T00:00:00.000Z',base={createdAt:at,updatedAt:at,deletedAt:null};
const project=(id:string,name:string,n=1):Category=>({...base,id,name,sortKey:CATEGORY_MANUAL_PREFIX+String(n).padStart(30,'0')});
const snapshot=(categories:Category[]):Snapshot=>({categories,sections:[],tasks:[]});
const apply=(data:Snapshot,changes:Change[])=>({...data,categories:data.categories.map(row=>changes.find(change=>change.entity==='categories'&&change.value.id===row.id)?.value as Category??row)});
test('underscore, parent, case/width variants and new siblings receive deterministic matching family colors',()=>{
 for(const names of [['업무','업무_스킨메드','업무_다림',' 업무 / 기타'],['개인','개인_기타'],['PhD','phd_JP','ＰｈＤ＿Research'],['Research_A','Research_B']])assert.equal(new Set(names.map(name=>projectFamilyColor(name).id)).size,1);
 assert.equal(projectFamilyColor('업무_기타').id,'blue');assert.equal(projectFamilyColor('개인_기타').id,'orange');assert.notEqual(projectFamilyColor('업무').id,projectFamilyColor('개인').id);
 const row=autoColorProject(project('new','업무_새 프로젝트'));assert.equal(projectColorMode(row),'auto');assert.equal(projectColor(row)?.id,'blue');assert.equal(projectOrderKey(row),project('new','x').sortKey);
});
test('backfill is nonmutating and idempotent; explicit, archived, deleted and internal projects are preserved with all child data',()=>{
 const manual={...project('manual','업무_수동'),sortKey:'~project-color-v1:rose|001'},archived={...project('old','업무_레거시'),sortKey:'~project-legacy-v1:'+at+'|001'},deleted={...project('deleted','업무_삭제'),deletedAt:at};const data=snapshot([project('work','업무_연구'),manual,archived,deleted,project('inbox','Inbox'),project('slate_routines_v1','업무_내부')]);const before=structuredClone(data),changes=planProjectFamilyColors(data);assert.deepEqual(changes.map(change=>change.value.id),['work']);const after=apply(data,changes);assert.deepEqual(data,before);assert.deepEqual(after.sections,before.sections);assert.deepEqual(after.tasks,before.tasks);assert.deepEqual(planProjectFamilyColors(after),[]);assert.deepEqual(after.categories.slice(1),before.categories.slice(1));
});
test('automatic rename changes families while an explicit choice survives even when it matched the old automatic color',()=>{
 const row=autoColorProject(project('a','업무_새'));assert.equal(projectColor(autoColorProject({...row,name:'개인_새'}))?.id,'orange');const data=snapshot([row]),change=setProjectColor(data,'a','blue')[0];assert(change);const manual=change.value as Category;assert.equal(projectColorMode(manual),'manual');assert.equal(projectColor(autoColorProject({...manual,name:'개인_새'}))?.id,'blue');assert.equal(describeOperation(data,[change]),'프로젝트 색상 변경');const restored=setProjectColor(snapshot([{...manual,name:'개인_새'}]),'a',null)[0].value as Category;assert.equal(projectColorMode(restored),'auto');assert.equal(projectColor(restored)?.id,'orange');
});
test('stored automatic mode/color survives reorder, reset, JSON sync and legacy/restore without changing order or IDs',()=>{
 let data=snapshot([autoColorProject(project('a','업무_가',1)),autoColorProject(project('b','개인_나',2))]);const oldKeys=data.categories.map(projectOrderKey);data=apply(data,reorderCategories(data.categories,'a','b','after'));assert.deepEqual(sidebarCategories(data.categories).map(row=>row.id),['b','a']);assert(data.categories.every(row=>projectColorMode(row)==='auto'));data=apply(data,resetCategoryOrder(data.categories));const received:Snapshot=JSON.parse(JSON.stringify(data));assert.deepEqual(planProjectFamilyColors(received),[]);assert.equal(projectColor(received.categories[0])?.id,'blue');const archived=apply(received,setProjectLegacy(received,'a',true));assert(isLegacyProject(archived.categories[0]));assert.equal(projectColorMode(archived.categories[0]),'auto');const restored=apply(archived,setProjectLegacy(archived,'a',false));assert.equal(restored.categories[0].sortKey,received.categories[0].sortKey);assert.equal(oldKeys.length,2);
});
test('timetable palettes distinguish individual projects while persisted sidebar family colors remain unchanged',()=>{
 const rows=[autoColorProject(project('a','업무_A')),autoColorProject(project('b','업무_B')),{...project('c','업무_C'),sortKey:'~project-color-v1:rose|001'}];for(const tone of ['light','dark'] as const){const colors=timetableCategoryColors(rows,tone);assert.notDeepEqual(colors.get('a'),colors.get('b'));assert.notDeepEqual(colors.get('a'),colors.get('c'));assert.equal(projectColor(rows[0])?.id,projectColor(rows[1])?.id);}
});
