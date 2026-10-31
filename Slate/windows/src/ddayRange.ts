import {addDays} from './domain';
import type {Task} from './types';
export type DdayRange={mode:'all'|'due'|'30'|'90'|'365'|'custom'|'days';until:string;days?:number;tabId?:string};
export type DdayRangeTab={id:string;name:string;range:DdayRange};
export const ddayRangeKey='slate.dday.range.v1';
export const ddayRangeTabsKey='slate.dday.range-tabs.v1';
export const ddayRangeNamesKey='slate.dday.range-names.v1';
export function parseDdayRangeNames(raw:string|null):Record<string,string>{
  try{const value=JSON.parse(raw??'null');if(!value||typeof value!=='object'||Array.isArray(value))return {};
    return Object.fromEntries(Object.entries(value).filter(([id,name])=>!!id&&id.length<=128&&!['__proto__','constructor','prototype'].includes(id)&&typeof name==='string'&&!!name.trim()).map(([id,name])=>[id,(name as string).trim().slice(0,32)]));
  }catch{return {};}
}
/** All and Today/Past stay first; future ranges follow their cutoff with stable ties. */
export function sortDdayRangeTabs(tabs:DdayRangeTab[],today:string):DdayRangeTab[]{
  const rank=(tab:DdayRangeTab)=>tab.range.mode==='all'?0:tab.range.mode==='due'?1:2;
  return [...tabs].sort((a,b)=>rank(a)-rank(b)||(rank(a)<2?0:ddayRangeEnd(a.range,today)!.localeCompare(ddayRangeEnd(b.range,today)!)));
}
export const validRangeDays=(days:number)=>Number.isInteger(days)&&days>=1&&days<=36500;
export const validRangeDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(new Date(value+'T12:00:00Z').getTime())&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export function parseDdayRange(raw:string|null,today:string):DdayRange{
  const fallback:DdayRange={mode:'all',until:addDays(today,30)};
  try{const saved=JSON.parse(raw??'null');if(!saved||!['all','due','30','90','365','custom','days'].includes(saved.mode))return fallback;
    if(saved.mode==='custom'&&!validRangeDate(saved.until??''))return fallback;
    if(saved.mode==='days'&&!validRangeDays(saved.days))return fallback;
    return {mode:saved.mode,until:typeof saved.until==='string'&&validRangeDate(saved.until)?saved.until:fallback.until,...(saved.mode==='days'?{days:saved.days}:{}),...((saved.mode==='custom'||saved.mode==='days')&&typeof saved.tabId==='string'?{tabId:saved.tabId}:{})};
  }catch{return fallback;}
}
export function parseDdayRangeTabs(raw:string|null,today:string):DdayRangeTab[]{
  try{
    const saved=JSON.parse(raw??'null');if(!Array.isArray(saved))return [];
    const tabs:DdayRangeTab[]=[],ids=new Set<string>();
    for(const value of saved){
      if(!value||typeof value.id!=='string'||!value.id||['all','due','30','90','365','custom','days'].includes(value.id)||ids.has(value.id)||typeof value.name!=='string'||!value.name.trim())continue;
      const range=parseDdayRange(JSON.stringify(value.range),today);
      if(range.mode!=='custom'&&range.mode!=='days')continue;
      tabs.push({id:value.id,name:value.name.trim().slice(0,32),range:{...range,tabId:value.id}});ids.add(value.id);
    }
    return tabs;
  }catch{return [];}
}
export function ddayRangeEnd(range:DdayRange,today:string):string|null{
  return range.mode==='all'?null:range.mode==='due'?today:range.mode==='custom'?range.until:addDays(today,range.mode==='days'?range.days!:Number(range.mode));
}
export function tasksInDdayRange(tasks:Task[],range:DdayRange,today:string):Task[]{
  if(range.mode==='due')return tasks.filter(task=>!!task.deadlineDate&&task.deadlineDate<=today);
  const end=ddayRangeEnd(range,today);
  return end===null?tasks:tasks.filter(task=>!!task.deadlineDate&&task.deadlineDate>=today&&task.deadlineDate<=end);
}
