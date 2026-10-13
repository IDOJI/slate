import {addDays} from './domain';
import type {Task} from './types';
export type DdayRange={mode:'all'|'30'|'90'|'365'|'custom';until:string};
export const ddayRangeKey='slate.dday.range.v1';
export const validRangeDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(new Date(value+'T12:00:00Z').getTime())&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export function parseDdayRange(raw:string|null,today:string):DdayRange{
  const fallback:DdayRange={mode:'all',until:addDays(today,30)};
  try{const saved=JSON.parse(raw??'null');if(!saved||!['all','30','90','365','custom'].includes(saved.mode))return fallback;
    if(saved.mode==='custom'&&!validRangeDate(saved.until??''))return fallback;
    return {mode:saved.mode,until:typeof saved.until==='string'&&validRangeDate(saved.until)?saved.until:fallback.until};
  }catch{return fallback;}
}
export function ddayRangeEnd(range:DdayRange,today:string):string|null{
  return range.mode==='all'?null:range.mode==='custom'?range.until:addDays(today,Number(range.mode));
}
export function tasksInDdayRange(tasks:Task[],range:DdayRange,today:string):Task[]{
  const end=ddayRangeEnd(range,today);
  return end===null?tasks:tasks.filter(task=>!!task.deadlineDate&&task.deadlineDate>=today&&task.deadlineDate<=end);
}
