import type {Category} from './types';
import type {QuickTaskContext} from './quickTask';
import {parseQuickInput} from './quickInput';

/** A D-Day belongs to the active category tab, never a previously selected task/section. */
export function ddayCreationContext(categories:Category[],group:string,today:string):QuickTaskContext{
  return {categoryId:group!=='all'&&categories.some(c=>c.id===group&&!c.deletedAt)?group:'inbox',sectionId:null,afterId:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:today,ddayEnabled:true};
}
export function ddayCreationError(title:string,deadline:string,categories:Category[],today:string):string{
  const parsed=parseQuickInput(title,categories,today);
  if(parsed.errors.length)return parsed.errors.join(' ');
  if(!parsed.title.trim())return '';
  if(parsed.title.length>500)return '할 일 제목은 500자까지 입력할 수 있어요.';
  const date=parsed.deadlineDate??deadline;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return 'D-Day 기준일을 지정해 주세요.';
  const [y,m,d]=date.split('-').map(Number),value=new Date(y,m-1,d,12);
  return y>=1000&&y<=9999&&value.getFullYear()===y&&value.getMonth()===m-1&&value.getDate()===d?'':'D-Day 기준일을 지정해 주세요.';
}
