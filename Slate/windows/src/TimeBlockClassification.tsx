import {categoryFamilyStyle} from './categoryFamilies';
import {SearchableOrganizationField} from './SearchableOrganizationField';
import {t as tr,localeTag} from './i18n';
import {parseQuickInput} from './quickInput';
import {withoutCategoryDirectives} from './timeBlockClassificationModel';
import type {Category,Section} from './types';
import {timetableCategoryVisible,type TimetableScope} from './timetableScope';

type Classification={title:string;categoryId:string;sectionId:string|null};
export function TimeBlockClassification({draft,categories,sections,today,saving,onChange,scope='all',onShowAll}:{draft:Classification;categories:Category[];sections:Section[];today:string;saving:boolean;onChange:(value:Classification)=>void;scope?:TimetableScope;onShowAll?:()=>void}){
 const live=categories.filter(c=>!c.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id)),parsed=parseQuickInput(draft.title,live,today);
 const categoryId=parsed.categoryId??draft.categoryId,newCategory=parsed.newCategoryName;
 const availableSections=sections.filter(s=>!s.deletedAt&&s.categoryId===categoryId&&!newCategory).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
 const sectionId=!parsed.tokens.some(token=>token.kind==='category')&&availableSections.some(s=>s.id===draft.sectionId)?draft.sectionId! : '';
 const choose=(id:string,section:string|null)=>{if(!live.some(c=>c.id===id))return;onChange({title:withoutCategoryDirectives(draft.title,live,today),categoryId:id,sectionId:section});};
 return <div className="time-draft-classification">
  <label>{tr('카테고리')}<SearchableOrganizationField label={tr('영역 검색')} placeholder={tr('영역 검색…')} style={categoryFamilyStyle(newCategory??live.find(c=>c.id===categoryId)?.name??'Inbox')} value={newCategory?'new-category-preview':categoryId} previewLabel={newCategory?newCategory+' · '+tr('새 카테고리 만들기'):undefined} options={live.map(category=>({value:category.id,label:category.name+(live.filter(c=>c.name===category.name).length>1?' · '+category.id.slice(-6):''),style:categoryFamilyStyle(category.name)}))} busy={saving} onSelect={id=>choose(id,id===categoryId&&!newCategory?sectionId||null:null)}/></label>
  <label>{tr('섹션')}<select aria-label={tr('시간 블록 섹션')} value={sectionId} disabled={saving||!availableSections.length} onChange={e=>choose(categoryId,e.target.value||null)}><option value="">{tr('섹션 없음')}</option>{availableSections.map(section=><option key={section.id} value={section.id}>{section.name}</option>)}</select></label>
  {!timetableCategoryVisible(newCategory??live.find(c=>c.id===categoryId)?.name??'Inbox',scope)&&<p className="hint" style={{gridColumn:'1 / -1'}} role="status">{tr('이 프로젝트는 현재 보기에서 숨겨집니다. 전체에서 확인할 수 있습니다.')} {onShowAll&&<button type="button" className="text-button" disabled={saving} onClick={onShowAll}>{tr('전체에서 만들기')}</button>}</p>}
 </div>;
}
