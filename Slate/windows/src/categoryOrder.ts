import {isLegacyProject,projectOrderKey,withProjectOrder} from './projectLifecycle';
import type {Category,Change} from './types';
import {compare} from './domain';

// A versioned prefix in the existing sortable TEXT field carries manual mode
// through the normal category mutation/outbox path, without a new sync schema.
export const CATEGORY_MANUAL_PREFIX='~category-order-v1:';
const names=new Intl.Collator('ko',{sensitivity:'base',numeric:true});
const manual=(row:Category)=>projectOrderKey(row).startsWith(CATEGORY_MANUAL_PREFIX)&&/^\d+$/.test(projectOrderKey(row).slice(CATEGORY_MANUAL_PREFIX.length));
export const hasManualCategoryOrder=(rows:Category[])=>rows.some(row=>row.id!=='inbox'&&manual(row));
export const compareCategoryNames=(a:Category,b:Category)=>names.compare(a.name.trim(),b.name.trim())||a.id.localeCompare(b.id,'en');
export type CategoryOrderMode='name'|'manual';
export function sidebarCategories(rows:Category[],mode?:CategoryOrderMode):Category[]{
 const custom=mode==='manual'||mode!=='name'&&hasManualCategoryOrder(rows);
 return rows.filter(row=>row.id!=='inbox'&&!row.deletedAt&&!isLegacyProject(row)).sort((a,b)=>custom?(Number(manual(b))-Number(manual(a))||(manual(a)&&manual(b)?compare({...a,sortKey:projectOrderKey(a)},{...b,sortKey:projectOrderKey(b)}):compareCategoryNames(a,b))):compareCategoryNames(a,b));
}
export function reorderCategories(rows:Category[],id:string,targetId:string,edge:'before'|'after',mode?:CategoryOrderMode):Change[]{
 const ordered=sidebarCategories(rows,mode),from=ordered.findIndex(row=>row.id===id),target=ordered.findIndex(row=>row.id===targetId);
 if(from<0||target<0||id===targetId)return [];
 const next=ordered.filter(row=>row.id!==id),index=next.findIndex(row=>row.id===targetId)+(edge==='after'?1:0);
 next.splice(index,0,ordered[from]);
 if(next.every((row,i)=>row.id===ordered[i].id))return [];
 const now=new Date().toISOString();
 return next.flatMap((row,i)=>{const sortKey=withProjectOrder(row,CATEGORY_MANUAL_PREFIX+String(i+1).padStart(30,'0'));return row.sortKey===sortKey?[]:[{entity:'categories' as const,value:{...row,sortKey,updatedAt:now}}];});
}
export function moveCategory(rows:Category[],id:string,direction:-1|1,mode?:CategoryOrderMode):Change[]{
 const ordered=sidebarCategories(rows,mode),from=ordered.findIndex(row=>row.id===id),target=ordered[from+direction];
 return from<0||!target?[]:reorderCategories(rows,id,target.id,direction<0?'before':'after',mode);
}
export function resetCategoryOrder(rows:Category[]):Change[]{
 if(!hasManualCategoryOrder(rows))return [];
 // Tombstones must lose the mode marker too; otherwise deleting the last
 // visible category would make the mode reappear on a later restore/restart.
 const ordered=[...rows.filter(row=>row.id!=='inbox'&&!row.deletedAt&&!isLegacyProject(row)).sort(compareCategoryNames),...rows.filter(row=>row.id!=='inbox'&&!!row.deletedAt&&!isLegacyProject(row)).sort(compare)];
 const now=new Date().toISOString();
 return ordered.map((row,i)=>({entity:'categories',value:{...row,sortKey:withProjectOrder(row,String(i+1).padStart(30,'0')),updatedAt:now}}));
}
export function categoryDotIndex(id:string){return [...id].reduce((hash,char)=>(Math.imul(hash,31)+char.charCodeAt(0))>>>0,0)%4;}
