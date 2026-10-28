import type {Category} from './types';
import type {QuickTaskContext} from './quickTask';
import {parseQuickInput} from './quickInput';
import {isLegacyProject} from './projectLifecycle';

/** A D-Day belongs to the active category tab, never a previously selected task/section. */
export function ddayCreationContext(categories:Category[],group:string,today:string):QuickTaskContext{
  return {categoryId:group!=='all'&&categories.some(c=>c.id===group&&!c.deletedAt)?group:'inbox',sectionId:null,afterId:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:today,ddayEnabled:true};
}
export function ddayTitleWithoutCategory(title:string,categories:Category[],today:string):string{
  const tokens=parseQuickInput(title,categories,today).tokens.filter(token=>token.kind==='category');
  return tokens.reverse().reduce((text,token)=>text.slice(0,token.start)+text.slice(token.end),title);
}
export function ddayCreationError(title:string,deadline:string,categories:Category[],today:string,categoryId?:string):string{
  const parsed=parseQuickInput(title,categories,today);
  if(parsed.errors.length)return parsed.errors.join(' ');
  if(!parsed.title.trim())return '';
  if(categoryId&&!parsed.newCategoryName&&!categories.some(c=>c.id===(parsed.categoryId??categoryId)&&!c.deletedAt&&!isLegacyProject(c)))return '선택한 프로젝트를 사용할 수 없습니다. 다른 프로젝트를 선택해 주세요.';
  if(parsed.title.length>500)return '할 일 제목은 500자까지 입력할 수 있어요.';
  const date=parsed.deadlineDate??deadline;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return 'D-Day 기준일을 지정해 주세요.';
  const [y,m,d]=date.split('-').map(Number),value=new Date(y,m-1,d,12);
  return y>=1000&&y<=9999&&value.getFullYear()===y&&value.getMonth()===m-1&&value.getDate()===d?'':'D-Day 기준일을 지정해 주세요.';
}
