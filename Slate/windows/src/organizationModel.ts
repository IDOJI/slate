import {isLegacyProject} from './projectLifecycle';
import {compare} from './domain';
import {normalizedOrganizationName,trimUnicode14} from './unicodeNames';
import type {Category,Change,Section} from './types';

/** Unicode 15 White_Space trim + platform NFKC + frozen Unicode 15 full case folding. */
export function normalizeOrganizationName(name:string){return normalizedOrganizationName(name);}
export function validateOrganizationName(name:string,siblings:ReadonlyArray<{id:string;name:string}>,exceptId?:string):string{
 const value=trimUnicode14(name);
 if(!value)throw Error('이름을 입력해 주세요.');
 if(/[\u0000-\u001f\u007f-\u009f]/u.test(value))throw Error('이름에 제어 문자를 사용할 수 없습니다.');
 if([...value].length>80)throw Error('이름은 80자까지 입력할 수 있습니다.');
 const normalized=normalizeOrganizationName(value);
 // Deleted/archived siblings remain reserved until an explicit restore/rename.
 if(siblings.some(row=>row.id!==exceptId&&normalizeOrganizationName(row.name)===normalized))throw Error('같은 위치에 이미 사용 중인 이름입니다. 다른 이름을 입력해 주세요.');
 return value;
}
export function sidebarLists(rows:Section[],categoryId:string){return rows.filter(row=>row.categoryId===categoryId&&!row.deletedAt).sort(compare);}
/** Reorder references only. Cross-area drops never become implicit moves. */
export function reorderLists(rows:Section[],id:string,targetId:string,edge:'before'|'after'):Change[]{
 const source=rows.find(row=>row.id===id&&!row.deletedAt),target=rows.find(row=>row.id===targetId&&!row.deletedAt);
 if(!source||!target||source.id===target.id||source.categoryId!==target.categoryId)return [];
 const ordered=sidebarLists(rows,source.categoryId),next=ordered.filter(row=>row.id!==id);
 next.splice(next.findIndex(row=>row.id===targetId)+(edge==='after'?1:0),0,source);
 if(next.every((row,index)=>row.id===ordered[index].id))return [];
 const gap=(10n**30n)/BigInt(next.length+1),now=new Date().toISOString();
 return next.flatMap((row,index)=>{const sortKey=(gap*BigInt(index+1)).toString().padStart(30,'0');return row.sortKey===sortKey?[]:[{entity:'sections' as const,value:{...row,sortKey,updatedAt:now}}];});
}
export function organizationDestination(categories:Category[],sections:Section[],categoryId:string,sectionId:string|null){
 if(!categories.some(row=>row.id===categoryId&&!row.deletedAt&&!isLegacyProject(row)))throw Error('선택한 영역을 사용할 수 없습니다. 다른 영역을 선택해 주세요.');
 if(sectionId&&!sections.some(row=>row.id===sectionId&&row.categoryId===categoryId&&!row.deletedAt))throw Error('선택한 목록을 사용할 수 없습니다. 목록을 다시 선택해 주세요.');
 return {categoryId,sectionId};
}
export function reorderPosition<T extends {id:string}>(rows:T[],id:string,index:number):{targetId:string;edge:'before'|'after'}|null{
 const from=rows.findIndex(row=>row.id===id),to=Math.max(0,Math.min(rows.length-1,index));
 if(from<0||from===to)return null;
 return {targetId:rows[to].id,edge:to<from?'before':'after'};
}
