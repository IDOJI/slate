import {createSection} from './domain';
import {normalizeOrganizationName,validateOrganizationName} from './organizationModel';
import {isLegacyProject} from './projectLifecycle';
import {parseQuickInput} from './quickInput';
import {prepareQuickTask,type QuickTaskContext} from './quickTask';
import type {Snapshot} from './types';

/** Pure plan: group + task enter the same native transaction/outbox. Cancel writes nothing. */
export function prepareTimeBlockTask(data:Snapshot,context:QuickTaskContext&{newSectionName?:string},text:string,today:string){
 const parsed=parseQuickInput(text,data.categories,today);
 if(!context.newSectionName||parsed.tokens.some(token=>token.kind==='category'))return prepareQuickTask(data,context,text,today);
 if(!data.categories.some(c=>c.id===context.categoryId&&!c.deletedAt&&!isLegacyProject(c)))throw Error('프로젝트를 찾을 수 없습니다.');
 const siblings=data.sections.filter(s=>s.categoryId===context.categoryId),matches=siblings.filter(s=>!s.deletedAt&&normalizeOrganizationName(s.name)===normalizeOrganizationName(context.newSectionName!));
 if(matches.length>1)throw Error('같은 위치에 이미 사용 중인 이름입니다. 다른 이름을 입력해 주세요.');
 const existing=matches[0],name=existing?.name??validateOrganizationName(context.newSectionName,siblings);
 const section=existing??createSection(data,context.categoryId,name),next=existing?data:{...data,sections:[...data.sections,section]};
 const result=prepareQuickTask(next,{...context,sectionId:section.id,afterId:null},text,today);
 return {...result,changes:existing?result.changes:[{entity:'sections' as const,value:section},...result.changes]};
}
