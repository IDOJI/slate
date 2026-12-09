import {isLegacyProject} from './projectLifecycle';
import {normalizeOrganizationName,validateOrganizationName} from './organizationModel';
import {formatTaskNotes,parseTaskNotes} from './subtasks';
import {uniqueTags} from './tagNames';
import {createCategory,createSection,dateKey,moveTaskToCategory,newTask} from './domain';
import {parseQuickInput} from './quickInput';
import type {Change,Snapshot,Task} from './types';

export type QuickTaskContext=Parameters<typeof newTask>[1];
/** Create a pending group and its task in one mutation, using the latest snapshot. */
export function prepareTimeBlockWithGroup(data:Snapshot,context:QuickTaskContext,text:string,groupName:string,today=dateKey()):{task:Task;changes:Change[]}{
 const prepared=prepareQuickTask(data,context,text,today),projectId=prepared.task.categoryId;
 const siblings=data.sections.filter(section=>section.categoryId===projectId);
 const match=siblings.filter(section=>!section.deletedAt&&normalizeOrganizationName(section.name)===normalizeOrganizationName(groupName));
 if(match.length>1)throw Error('이름이 같은 그룹이 여러 개 있습니다. 그룹을 직접 선택해 주세요.');
 const existing=match[0],name=existing?existing.name:validateOrganizationName(groupName,siblings);
 const section=existing??createSection(data,projectId,name),task={...prepared.task,sectionId:section.id};
 const changes=prepared.changes.map(change=>change.entity==='tasks'&&change.value.id===task.id?{...change,value:task}:change);
 const insertion=changes.findIndex(change=>change.entity==='tasks');
 if(!existing)changes.splice(insertion<0?changes.length:insertion,0,{entity:'sections',value:section});
 return {task,changes};
}

/** Build one atomic mutation from the current snapshot; this function never writes. */
export function prepareQuickTask(data:Snapshot,context:QuickTaskContext,text:string,today=dateKey()):{task:Task;changes:Change[]}{
  const parsed=parseQuickInput(text,data.categories,today);
  if(parsed.errors.length)throw new Error(parsed.errors.join(' '));
  if(!parsed.title.trim())throw new Error('할 일 제목을 입력해 주세요.');
  if(parsed.title.length>500)throw new Error('할 일 제목은 500자까지 입력할 수 있어요.');

  // Parse before allocating either row: invalid dates/titles must not leave a
  // category behind. Reusing the latest snapshot also avoids stale-preview duplicates.
  if(parsed.newCategoryName&&data.categories.some(row=>isLegacyProject(row)&&normalizeOrganizationName(row.name)===normalizeOrganizationName(parsed.newCategoryName!)))throw Error('같은 이름의 레거시 프로젝트가 있습니다. 먼저 복원해 주세요.');
  const category=parsed.newCategoryName?createCategory(data,parsed.newCategoryName):null;
  const explicitCategory=parsed.tokens.some(token=>token.kind==='category');
  const target:QuickTaskContext={
    ...context,
    categoryId:category?.id??parsed.categoryId??context.categoryId,
    sectionId:explicitCategory?null:context.sectionId,
    afterId:explicitCategory?null:context.afterId,
    scheduledDate:parsed.scheduledDate??context.scheduledDate,
    deadlineDate:parsed.deadlineDate??context.deadlineDate,
    ddayEnabled:parsed.ddayEnabled||!!context.ddayEnabled,
  };
  const next=category?{...data,categories:[...data.categories,category]}:data;
  const created=newTask(next,target,parsed.title),task={...created.task,notes:parsed.tags.length?formatTaskNotes({memo:'',subtasks:[],tags:parsed.tags}):created.task.notes};
  const changes=created.changes.map(change=>change.entity==='tasks'&&change.value.id===task.id?{...change,value:task}:change);
  return {task,changes:category?[{entity:'categories',value:category},...changes]:changes};
}

/** Opening an editor must not reinterpret literal title markers as metadata. */
export function editableTaskTitle(title:string):string{
  return title.replace(/(^|\s)(?=[#@$]|\\+[#@$])/gu,'$1\\');
}

export function prepareQuickTaskEdit(data:Snapshot,taskId:string,raw:string,today=dateKey()):{task:Task;changes:Change[]}{
  const current=data.tasks.find(t=>t.id===taskId&&!t.deletedAt);
  if(!current||!data.categories.some(c=>c.id===current.categoryId&&!c.deletedAt)||
    (current.sectionId&&!data.sections.some(s=>s.id===current.sectionId&&s.categoryId===current.categoryId&&!s.deletedAt)))throw new Error('수정할 할 일을 찾을 수 없어요. 먼저 휴지통에서 복구해 주세요.');
  const parsed=parseQuickInput(raw,data.categories,today);
  if(parsed.errors.length)throw new Error(parsed.errors.join(' '));
  if(!parsed.title.trim())throw new Error('할 일 제목을 입력해 주세요.');
  if(parsed.title.length>500)throw new Error('할 일 제목은 500자까지 입력할 수 있어요.');

  if(parsed.newCategoryName&&data.categories.some(row=>isLegacyProject(row)&&normalizeOrganizationName(row.name)===normalizeOrganizationName(parsed.newCategoryName!)))throw Error('같은 이름의 레거시 프로젝트가 있습니다. 먼저 복원해 주세요.');
  const category=parsed.newCategoryName?createCategory(data,parsed.newCategoryName):null;
  const next=category?{...data,categories:[...data.categories,category]}:data;
  const targetCategory=category?.id??parsed.categoryId??current.categoryId;
  const moved=moveTaskToCategory(next,taskId,targetCategory);
  const positioned=(moved.find(change=>change.entity==='tasks'&&change.value.id===taskId)?.value as Task|undefined)??current;
  const task:Task={
    ...positioned,title:parsed.title,
    notes:parsed.tags.length?formatTaskNotes({...parseTaskNotes(current.notes),tags:uniqueTags([...(parseTaskNotes(current.notes).tags??[]),...parsed.tags])}):current.notes,
    scheduledDate:parsed.scheduledDate??current.scheduledDate,
    deadlineDate:parsed.deadlineDate??current.deadlineDate,
    ddayEnabled:parsed.ddayEnabled||current.ddayEnabled,
    updatedAt:new Date().toISOString(),
  };
  const changes:Change[]=category?[{entity:'categories',value:category}]:[];
  changes.push(...moved.filter(change=>change.value.id!==taskId),{entity:'tasks',value:task});
  return {task,changes};
}
