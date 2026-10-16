import {categoryFamilyStyle} from './categoryFamilies';
import {t as tr,localeTag} from './i18n';
import {parseQuickInput} from './quickInput';
import {withoutCategoryDirectives} from './timeBlockClassificationModel';
import type {Category,Section} from './types';

type Classification={title:string;categoryId:string;sectionId:string|null};
export function TimeBlockClassification({draft,categories,sections,today,saving,onChange}:{draft:Classification;categories:Category[];sections:Section[];today:string;saving:boolean;onChange:(value:Classification)=>void}){
 const live=categories.filter(c=>!c.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id)),parsed=parseQuickInput(draft.title,live,today);
 const categoryId=parsed.categoryId??draft.categoryId,newCategory=parsed.newCategoryName;
 const availableSections=sections.filter(s=>!s.deletedAt&&s.categoryId===categoryId&&!newCategory).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
 const sectionId=!parsed.tokens.some(token=>token.kind==='category')&&availableSections.some(s=>s.id===draft.sectionId)?draft.sectionId! : '';
 const choose=(id:string,section:string|null)=>{if(!live.some(c=>c.id===id))return;onChange({title:withoutCategoryDirectives(draft.title,live,today),categoryId:id,sectionId:section});};
 return <div className="time-draft-classification">
  <label>{tr('카테고리')}<select style={categoryFamilyStyle(newCategory??live.find(c=>c.id===categoryId)?.name??'Inbox')} aria-label={tr('시간 블록 카테고리')} value={newCategory?'new-category-preview':categoryId} disabled={saving} onChange={e=>choose(e.target.value,null)}>{newCategory&&<option value="new-category-preview" style={categoryFamilyStyle(newCategory)} disabled>{newCategory} · {tr('새 카테고리 만들기')}</option>}{live.map(category=><option key={category.id} value={category.id} style={categoryFamilyStyle(category.name)}>{category.name}{live.filter(c=>c.name===category.name).length>1?' · '+category.id.slice(-6):''}</option>)}</select></label>
  <label>{tr('섹션')}<select aria-label={tr('시간 블록 섹션')} value={sectionId} disabled={saving||!availableSections.length} onChange={e=>choose(categoryId,e.target.value||null)}><option value="">{tr('섹션 없음')}</option>{availableSections.map(section=><option key={section.id} value={section.id}>{section.name}</option>)}</select></label>
 </div>;
}
