import {isLegacyProject,projectColor,projectColorMode} from './projectLifecycle';
import type {Change,Snapshot,Task} from './types';
import {parseTaskNotes} from './subtasks';

export function describeOperation(data:Snapshot,changes:Change[]):string|null{
 const meaningful=changes.filter(c=>!c.value.id.startsWith('slate_')&&!(c.entity==='tasks'&&(c.value as Task).categoryId.startsWith('slate_')));
 if(!meaningful.length)return null;
 for(const c of meaningful){
  const before=data[c.entity].find(row=>row.id===c.value.id),next=c.value;
  if(!before)return c.entity==='tasks'?'할 일 만들기':c.entity==='sections'?'목록 만들기':'영역 만들기';
  if(next.deletedAt!==before.deletedAt)return next.deletedAt?'휴지통으로 이동':'휴지통에서 복원';
  if(c.entity==='sections'&&(before as Snapshot['sections'][number]).categoryId!==(next as Snapshot['sections'][number]).categoryId)return '목록 이동';
  if(c.entity==='tasks'){
   const a=before as Task,b=next as Task;
   if(a.categoryId!==b.categoryId||a.sectionId!==b.sectionId)return '할 일 소속 변경';
   if(a.completedAt!==b.completedAt)return b.completedAt?'할 일 완료':'완료 취소';
   if(a.ddayEnabled!==b.ddayEnabled||a.deadlineDate!==b.deadlineDate)return '마감 변경';
   if(a.scheduledDate!==b.scheduledDate||a.scheduledStartMinute!==b.scheduledStartMinute||a.scheduledEndMinute!==b.scheduledEndMinute)return '일정 변경';
   if(JSON.stringify(parseTaskNotes(a.notes).priority)!==JSON.stringify(parseTaskNotes(b.notes).priority))return '우선순위 변경';
  }
  if(c.entity==='categories'&&isLegacyProject(before)!==isLegacyProject(next))return isLegacyProject(next)?'프로젝트 레거시 전환':'프로젝트 복원';
  if(c.entity==='categories'&&(projectColor(before)?.id!==projectColor(next)?.id||projectColorMode(before)!==projectColorMode(next)))return '프로젝트 색상 변경';
  if(next.sortKey!==before.sortKey)return c.entity==='categories'?'영역 순서 변경':c.entity==='sections'?'목록 순서 변경':'할 일 순서 변경';
  if('name'in next&&'name'in before&&next.name!==before.name)return '이름 변경';
 }
 return null;
}

export function mutationBaselines(data:Snapshot,changes:Change[]):Change[]{
 return changes.map(change=>({...change,before:change.before===undefined?data[change.entity].find(row=>row.id===change.value.id)??null:change.before}));
}
