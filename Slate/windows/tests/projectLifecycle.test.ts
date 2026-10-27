import assert from 'node:assert/strict';
import test from 'node:test';
import {PROJECT_LEGACY_PREFIX,isLegacyProject,projectLegacy,setProjectLegacy,workspaceData,projectColor,projectOrderKey,setProjectColor,projectColorMode,projectFamilyColor} from '../src/projectLifecycle';
import {CATEGORY_MANUAL_PREFIX,resetCategoryOrder,sidebarCategories,reorderCategories} from '../src/categoryOrder';
import {createCategory} from '../src/domain';
import {prepareQuickTask} from '../src/quickTask';
import {parseQuickInput} from '../src/quickInput';
import {organizationDestination} from '../src/organizationModel';
import {describeOperation} from '../src/operationModel';
import {activityEvents,type ActivityRow} from '../src/activityModel';
import {t} from '../src/i18n';
import type {Category,Snapshot} from '../src/types';
const at='2026-10-23T00:00:00.000Z',base={sortKey:'000000000000000000000000001000',createdAt:at,updatedAt:at,deletedAt:null};
function data():Snapshot{return {categories:[{...base,id:'inbox',name:'Inbox'},{...base,id:'study',name:'Research'},{...base,id:'work',name:'Work'}],sections:[{...base,id:'list',categoryId:'study',name:'Methods'}],tasks:[{...base,id:'task',categoryId:'study',sectionId:'list',title:'Research notes',notes:'Memo body',completedAt:at,scheduledDate:'2026-10-22',scheduledStartMinute:540,scheduledEndMinute:570,deadlineDate:'2026-10-22',ddayEnabled:true}]};}
function archive(snapshot:Snapshot){const change=setProjectLegacy(snapshot,'study',true)[0],row=change.value as Category;return {...snapshot,categories:snapshot.categories.map(c=>c.id===row.id?row:c)};}
test('legacy preserves project/task/list identities, notes, dates and order; workspace filtering is non-mutating and restoration is lossless',()=>{
 const source=data(),before=structuredClone(source),next=archive(source),row=next.categories.find(c=>c.id==='study')!;
 assert(isLegacyProject(row));assert.equal(row.deletedAt,null);assert.equal(projectLegacy(row)?.order,base.sortKey);assert.deepEqual(next.tasks,source.tasks);assert.deepEqual(next.sections,source.sections);assert.deepEqual(source,before);
 const workspace=workspaceData(next);assert(!workspace.categories.some(c=>c.id==='study'));assert.equal(workspace.tasks.length,0);assert.equal(workspace.sections.length,0);
 const restored=setProjectLegacy(next,'study',false)[0].value;assert.deepEqual({...restored,updatedAt:source.categories[1].updatedAt},source.categories[1]);assert.equal(describeOperation(source,setProjectLegacy(source,'study',true)),'프로젝트 레거시 전환');assert.equal(describeOperation(next,setProjectLegacy(next,'study',false)),'프로젝트 복원');assert.deepEqual(setProjectLegacy(next,'study',true),[]);
 const received=JSON.parse(JSON.stringify(next));assert(isLegacyProject(received.categories[1]));assert.deepEqual(workspaceData(received),workspace);
});
test('unfinished projects can be archived without completing, deleting or changing their tasks and can be restored losslessly',()=>{
 const source=data();source.tasks[0].completedAt=null;const before=structuredClone(source),changes=setProjectLegacy(source,'study',true),next=archive(source);
 assert.equal(changes.length,1);assert.equal(changes[0].entity,'categories');assert.deepEqual(source,before);assert.deepEqual(next.tasks,before.tasks);assert.deepEqual(next.sections,before.sections);
 assert.equal(workspaceData(next).tasks.length,0);assert.equal(next.tasks[0].completedAt,null);const restored=setProjectLegacy(next,'study',false)[0].value;
 assert.deepEqual({...restored,updatedAt:source.categories[1].updatedAt},source.categories[1]);assert.deepEqual(workspaceData({...next,categories:next.categories.map(row=>row.id==='study'?restored as Category:row)}).tasks,before.tasks);
});
test('protected or unavailable projects still cannot be archived',()=>{
 const source=data();assert.throws(()=>setProjectLegacy(source,'inbox',true));assert.throws(()=>setProjectLegacy({...source,categories:[...source.categories,{...base,id:'slate_internal',name:'Internal'}]},'slate_internal',true));assert.throws(()=>setProjectLegacy(source,'missing',true));source.categories[1].deletedAt=at;assert.throws(()=>setProjectLegacy(source,'study',true));
 assert(!isLegacyProject({...base,sortKey:PROJECT_LEGACY_PREFIX+'invalid'}));assert(!isLegacyProject({...base,sortKey:PROJECT_LEGACY_PREFIX+'2026-02-31T00:00:00.000Z|001'}));
});
test('a legacy project trashed by an older client remains reachable in Trash rather than disappearing from both places',()=>{
 const snapshot=archive(data());snapshot.categories[1].deletedAt=at;snapshot.tasks[0].deletedAt=at;snapshot.sections[0].deletedAt=at;const visible=workspaceData(snapshot);assert(visible.categories.some(c=>c.id==='study'&&c.deletedAt===at));assert.equal(visible.tasks.length,1);assert.equal(visible.sections.length,1);
});
test('legacy names are absent from quick selection and cannot silently receive tasks; new project creation never inherits legacy state',()=>{
 const source=archive(data());assert.equal(parseQuickInput('Task ##Research',source.categories,'2026-10-23').categoryId,null);assert.throws(()=>prepareQuickTask(source,{categoryId:'inbox',sectionId:null},'Task ##Research','2026-10-23'),/먼저 복원/);assert.throws(()=>prepareQuickTask(source,{categoryId:'study',sectionId:null},'Task','2026-10-23'),/복원/);assert.throws(()=>organizationDestination(source.categories,source.sections,'study',null));assert(!isLegacyProject(createCategory(source,'New project')));
 const manual=data();manual.categories[1].sortKey=CATEGORY_MANUAL_PREFIX+'000000000000000000000000000001';const next=archive(manual),archived=next.categories[1];assert(!sidebarCategories(next.categories).some(c=>c.id==='study'));assert(!resetCategoryOrder(next.categories).some(c=>c.value.id==='study'));assert.equal((setProjectLegacy(next,'study',false)[0].value).sortKey,manual.categories[1].sortKey);assert(isLegacyProject(archived));
});
test('activity reports name lifecycle actions, including inverse restoration, instead of describing them as an order change',()=>{
 const snapshot=data(),context={before:{areaId:'study',areaName:'Research',listId:null,listName:null},after:{areaId:'study',areaName:'Research',listId:null,listName:null}};
 const row:ActivityRow={position:1,at,kind:'change',label:'프로젝트 레거시 전환',changes:[{entity:'categories',id:'study',before:{id:'study',name:'Research',projectLegacy:false},after:{id:'study',name:'Research',projectLegacy:true},fields:['sortKey'],context,exactNames:true}]};
 assert.deepEqual(activityEvents([row],snapshot).find(e=>e.id==='local:1:0')!.actions,['프로젝트 레거시 전환']);row.kind='undo';row.changes[0].before!.projectLegacy=true;row.changes[0].after.projectLegacy=false;assert.deepEqual(activityEvents([row],snapshot).find(e=>e.id==='local:1:0')!.actions,['프로젝트 복원']);
});
test('project terminology applies to authored labels while user-created names remain literal',()=>{
 assert.equal(t('내 카테고리'),'내 프로젝트');assert.equal(t('영역 검색'),'프로젝트 검색');assert.equal(t('선택한 영역: {0}','내 영역'),'선택한 프로젝트: 내 영역');
});
test('explicit project colors preserve order and child data, compose with legacy/restore and can return to name-based automatic colors',()=>{
 const source=data(),before=structuredClone(source),change=setProjectColor(source,'study','teal')[0],colored={...source,categories:source.categories.map(row=>row.id===change.value.id?change.value as Category:row)};
 assert.equal(projectColor(colored.categories[1])?.id,'teal');assert.equal(projectOrderKey(colored.categories[1]),base.sortKey);assert.deepEqual(source,before);assert.deepEqual(colored.tasks,source.tasks);
 const archived=archive(colored);assert.equal(projectColor(archived.categories[1])?.id,'teal');const restored=setProjectLegacy(archived,'study',false)[0].value as Category;assert.equal(restored.sortKey,colored.categories[1].sortKey);assert.equal(projectColor(restored)?.id,'teal');
 const automatic=setProjectColor(colored,'study',null)[0].value as Category;assert.equal(projectOrderKey(automatic),source.categories[1].sortKey);assert.equal(projectColorMode(automatic),'auto');assert.equal(projectColor(automatic)?.id,projectFamilyColor(automatic.name).id);assert(!projectColor(createCategory(colored,'New project')));assert.equal(describeOperation(source,[change]),'프로젝트 색상 변경');
});
test('manual reordering, alphabetical reset and synced JSON retain each project color without affecting relative order',()=>{
 let source=data();source.categories[1].sortKey=CATEGORY_MANUAL_PREFIX+'000000000000000000000000000001';source.categories[2].sortKey=CATEGORY_MANUAL_PREFIX+'000000000000000000000000000002';
 const change=setProjectColor(source,'study','rose')[0];source={...source,categories:source.categories.map(row=>row.id===change.value.id?change.value as Category:row)};assert.deepEqual(sidebarCategories(source.categories).map(row=>row.id),['study','work']);
 const changes=reorderCategories(source.categories,'study','work','after'),after=source.categories.map(row=>changes.find(change=>change.value.id===row.id)?.value as Category??row);assert.deepEqual(sidebarCategories(after).map(row=>row.id),['work','study']);assert.equal(projectColor(after.find(row=>row.id==='study')!)?.id,'rose');
 const reset=resetCategoryOrder(after),cleared=after.map(row=>reset.find(change=>change.value.id===row.id)?.value as Category??row);assert.equal(projectColor(cleared.find(row=>row.id==='study')!)?.id,'rose');assert.deepEqual(sidebarCategories(JSON.parse(JSON.stringify(cleared))).map(row=>row.id),['study','work']);
});
