import type {Change,Snapshot} from './types';

const keyOf=(date:Date)=>`${String(date.getFullYear()).padStart(4,'0')}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
export function validPickerDate(day:string):boolean {
  const date=new Date(`${day}T12:00:00`);
  return /^\d{4}-\d{2}-\d{2}$/.test(day)&&day>='0001-01-01'&&day<='9999-12-31'&&!Number.isNaN(date.getTime())&&keyOf(date)===day;
}
export function pickerDay(day:string,offset:number):string|null {
  const date=new Date(`${day}T12:00:00`);date.setDate(date.getDate()+offset);
  const next=keyOf(date);return validPickerDate(next)?next:null;
}
export function pickerMonth(day:string,offset:number):string {
  const date=new Date(`${day}T12:00:00`),number=date.getDate();
  date.setDate(1);date.setMonth(date.getMonth()+offset);
  if(date.getFullYear()<1)return '0001-01-01';
  if(date.getFullYear()>9999)return '9999-12-31';
  const last=new Date(date);last.setMonth(last.getMonth()+1);last.setDate(0);
  date.setDate(Math.min(number,last.getDate()));return keyOf(date);
}
export function pickerKeyDate(day:string,key:string):string|null {
  const weekday=(new Date(`${day}T12:00:00`).getDay()+6)%7;
  const offsets:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-weekday,End:6-weekday};
  if(key==='PageUp'||key==='PageDown')return pickerMonth(day,key==='PageUp'?-1:1);
  return key in offsets?pickerDay(day,offsets[key])??day:null;
}
export function isTaskDateShortcut(event:Pick<KeyboardEvent,'key'|'code'|'metaKey'|'ctrlKey'|'shiftKey'|'altKey'|'isComposing'|'repeat'>,mac:boolean):boolean {
  return (mac?event.metaKey&&!event.ctrlKey:event.ctrlKey&&!event.metaKey)&&event.shiftKey&&!event.altKey&&!event.isComposing&&!event.repeat&&(event.code==='KeyC'||event.key.toLowerCase()==='c');
}
export function planTaskScheduledDate(data:Snapshot,id:string,day:string,expected:string|null):Change[] {
  if(!validPickerDate(day))throw Error('올바른 날짜를 선택하세요.');
  const task=data.tasks.find(row=>row.id===id&&!row.deletedAt);
  if(!task||!data.categories.some(row=>row.id===task.categoryId&&!row.deletedAt)||(task.sectionId&&!data.sections.some(row=>row.id===task.sectionId&&row.categoryId===task.categoryId&&!row.deletedAt)))throw Error('이 할 일은 더 이상 수정할 수 없습니다.');
  if(task.scheduledDate===day)return [];
  if(task.scheduledDate!==expected)throw Error('예정일이 다른 곳에서 변경되었습니다. 창을 닫고 다시 열어 주세요.');
  return [{entity:'tasks',value:{...task,scheduledDate:day,updatedAt:new Date().toISOString()}}];
}
