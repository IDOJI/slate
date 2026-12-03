import {studyDetails} from './examPlan';
import {workspaceData} from './projectLifecycle';
import {regularData} from './routines';
import {formatTaskNotes,parseTaskNotes} from './subtasks';
import {timetableCandidates} from './timetable';
import type {Change,Snapshot} from './types';

export type ChecklistDestination = {id:string;title:string;location:string};
export type ChecklistTransfer = (ids:string[],targetId:string,expected:string)=>Promise<string>;

export function transferChecklistItems(data:Snapshot,sourceId:string,targetId:string,ids:string[],expected:string):Change[] {
 const tasks=timetableCandidates(workspaceData(regularData(data)));
 const source=tasks.find(task=>task.id===sourceId),target=tasks.find(task=>task.id===targetId);
 if(!source||!target||source===target)throw Error('이동할 할 일을 다시 선택해 주세요.');
 if(source.notes!==expected)throw Error('하위 할 일이 변경되었습니다. 다시 확인해 주세요.');
 const from=parseTaskNotes(source.notes),to=parseTaskNotes(target.notes),selected=new Set(ids);
 const moving=from.subtasks.filter(item=>selected.has(item.id));
 if(!moving.length||moving.length!==selected.size)throw Error('하위 할 일이 변경되었습니다. 다시 확인해 주세요.');
 const slots=studyDetails(data).get(source.id)?.slots;
 if(moving.some(item=>item.studyCheck)||slots?.some(slot=>slot.items.some(id=>selected.has(id)))){
  throw Error('공부 일정이나 교재에 연결된 단계는 이 할 일 안에서 순서를 바꿀 수 있어요.');
 }
 if(to.subtasks.length+moving.length>100)throw Error('이동할 할 일에는 하위 할 일을 100개까지 담을 수 있어요.');
 if(to.subtasks.some(item=>selected.has(item.id)))throw Error('같은 하위 할 일이 이미 있습니다.');
 const now=new Date().toISOString();
 return [
  {entity:'tasks',before:source,value:{...source,updatedAt:now,notes:formatTaskNotes({...from,subtasks:from.subtasks.filter(item=>!selected.has(item.id))})}},
  {entity:'tasks',before:target,value:{...target,updatedAt:now,notes:formatTaskNotes({...to,subtasks:[...to.subtasks,...moving]})}},
 ];
}
