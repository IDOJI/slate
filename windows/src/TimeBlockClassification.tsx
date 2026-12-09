import {categoryFamilyStyle} from './categoryFamilies';
import {SearchableOrganizationField} from './SearchableOrganizationField';
import {t as tr,localeTag} from './i18n';
import {parseQuickInput} from './quickInput';
import {timeBlockProjectKey,timeBlockProjectMatches,withoutCategoryDirectives} from './timeBlockClassificationModel';
import {normalizeOrganizationName} from './organizationModel';
import type {Category,Section} from './types';
import {timetableCategoryVisible,type TimetableScope} from './timetableScope';

type Classification={title:string;categoryId:string;sectionId:string|null;newSectionName?:string|null;newSectionProject?:string|null};
export function TimeBlockClassification({draft,categories,sections,today,saving,onChange,scope='all',onShowAll}:{draft:Classification;categories:Category[];sections:Section[];today:string;saving:boolean;onChange:(value:Classification)=>void;scope?:TimetableScope;onShowAll?:()=>void}){
 const live=categories.filter(c=>!c.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id)),parsed=parseQuickInput(draft.title,live,today);
 const categoryId=parsed.categoryId??draft.categoryId,newCategory=parsed.newCategoryName;
 const availableSections=sections.filter(s=>!s.deletedAt&&s.categoryId===categoryId&&!newCategory).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
 const projectKey=timeBlockProjectKey(draft.title,draft.categoryId,live,today),newSectionName=timeBlockProjectMatches(draft.newSectionProject,draft.title,draft.categoryId,live,today)?draft.newSectionName:null;
 const sectionId=!parsed.tokens.some(token=>token.kind==='category')&&availableSections.some(s=>s.id===draft.sectionId)?draft.sectionId! : '';
 const choose=(id:string,section:string|null)=>{if(!live.some(c=>c.id===id))return;onChange({title:withoutCategoryDirectives(draft.title,live,today),categoryId:id,sectionId:section,newSectionName:id===categoryId&&!newCategory?newSectionName:null,newSectionProject:id===categoryId&&!newCategory&&newSectionName?'id:'+id:null});};
 return <div className="time-draft-classification">
  <label>{tr('카테고리')}<SearchableOrganizationField label={tr('영역 검색')} placeholder={tr('영역 검색…')} style={categoryFamilyStyle(newCategory??live.find(c=>c.id===categoryId)?.name??'Inbox')} value={newCategory?'new-category-preview':categoryId} previewLabel={newCategory?newCategory+' · '+tr('새 카테고리 만들기'):undefined} options={live.map(category=>({value:category.id,label:category.name+(live.filter(c=>c.name===category.name).length>1?' · '+category.id.slice(-6):''),style:categoryFamilyStyle(category.name)}))} busy={saving} onSelect={id=>choose(id,id===categoryId&&!newCategory?sectionId||null:null)}/></label>
  <label>{tr('섹션')}<SearchableOrganizationField label={tr('시간 블록 섹션')} placeholder={tr('목록 검색…')} value={sectionId} previewLabel={newSectionName?newSectionName+' · '+tr('새 그룹'):undefined} options={[{value:'',label:tr('섹션 없음')},...availableSections.map(section=>({value:section.id,label:section.name+(availableSections.filter(other=>other.name===section.name).length>1?' · '+section.id.slice(-6):'')}))]} busy={saving} canCreate={name=>!!name.trim()&&![tr('섹션 없음')].some(label=>normalizeOrganizationName(label)===normalizeOrganizationName(name))&&!sections.some(section=>!newCategory&&section.categoryId===categoryId&&normalizeOrganizationName(section.name)===normalizeOrganizationName(name))} onCreate={name=>onChange({title:draft.title,categoryId:draft.categoryId,sectionId:null,newSectionName:name,newSectionProject:projectKey})} onSelect={id=>{if(newCategory){onChange({...draft,sectionId:null,newSectionName:null,newSectionProject:null});return;}onChange({title:withoutCategoryDirectives(draft.title,live,today),categoryId,sectionId:id||null,newSectionName:null,newSectionProject:null});}}/></label>
  {!timetableCategoryVisible(newCategory??live.find(c=>c.id===categoryId)?.name??'Inbox',scope)&&<p className="hint" style={{gridColumn:'1 / -1'}} role="status">{tr('이 프로젝트는 현재 보기에서 숨겨집니다. 전체에서 확인할 수 있습니다.')} {onShowAll&&<button type="button" className="text-button" disabled={saving} onClick={onShowAll}>{tr('전체에서 만들기')}</button>}</p>}
 </div>;
}
