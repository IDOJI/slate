import {active,between} from './domain';
import type {Change,Snapshot} from './types';

export function selectRange(ids:string[],anchor:string|null,target:string){
  const end=ids.indexOf(target),start=ids.indexOf(anchor??'');
  return end<0?[]:start<0?[target]:ids.slice(Math.min(start,end),Math.max(start,end)+1);
}

export function dropTasks(data:Snapshot,ids:string[],categoryId:string,sectionId:string|null):Change[]{
  if(!active(data.categories).some(c=>c.id===categoryId))throw Error('이동할 카테고리가 없습니다.');
  if(sectionId&&!active(data.sections).some(s=>s.id===sectionId&&s.categoryId===categoryId))throw Error('이동할 섹션이 없습니다.');
  const moving=[...new Set(ids)].map(id=>data.tasks.find(t=>t.id===id&&!t.deletedAt)).filter(t=>!!t&&(t.categoryId!==categoryId||t.sectionId!==sectionId)&&data.categories.some(c=>c.id===t.categoryId&&!c.deletedAt)&&(!t.sectionId||data.sections.some(s=>s.id===t.sectionId&&!s.deletedAt)));
  if(!moving.length)return [];
  const rows=active(data.tasks).filter(t=>t.categoryId===categoryId&&t.sectionId===sectionId),now=new Date().toISOString();
  const all=[...rows,...moving],gap=10n**30n/BigInt(all.length+1);
  return all.map((t,i)=>({entity:'tasks',value:{...t!,categoryId,sectionId,sortKey:(gap*BigInt(i+1)).toString().padStart(30,'0'),updatedAt:now}}));
}

export function extendSelection(ids:string[],focus:string|null,anchor:string|null,direction:-1|1){
  if(!ids.length)return {focus:null,anchor:null,ids:[] as string[]};
  const index=ids.indexOf(focus??'');
  const next=index<0?(direction===1?0:ids.length-1):Math.max(0,Math.min(ids.length-1,index+direction));
  const start=ids.includes(anchor??'')?ids.indexOf(anchor!):index<0?next:index;
  return {focus:ids[next],anchor:ids[start],ids:ids.slice(Math.min(start,next),Math.max(start,next)+1)};
}

/** Append in selection order; preserve task fields and clear the old section. */
export function moveSelection(data:Snapshot,ids:string[],categoryId:string):Change[]{
  if(!active(data.categories).some(c=>c.id===categoryId))throw new Error('이동할 카테고리가 없습니다.');
  const moving=ids.map(id=>data.tasks.find(t=>t.id===id&&!t.deletedAt)).filter(t=>!!t&&t.categoryId!==categoryId);
  const rows=active(data.tasks).filter(t=>t.categoryId===categoryId&&!t.sectionId);
  const changes:Change[]=[],now=new Date().toISOString();
  let last=rows.at(-1)?.sortKey??null;
  for(const task of moving){
    const key=between(last,null);
    if(!key){
      const all=[...rows,...moving],gap=10n**30n/BigInt(all.length+1);
      return all.map((t,i)=>({entity:'tasks',value:{...t!,categoryId,sectionId:null,sortKey:(gap*BigInt(i+1)).toString().padStart(30,'0'),updatedAt:now}}));
    }
    changes.push({entity:'tasks',value:{...task!,categoryId,sectionId:null,sortKey:key,updatedAt:now}});last=key;
  }
  return changes;
}
