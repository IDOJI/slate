import {isThemeId,type ThemeId} from './themeCatalog';

export type ThemeSchedule={enabled:boolean;dayStart:string;nightStart:string;dayTheme:ThemeId;nightTheme:ThemeId};
export const DEFAULT_THEME_SCHEDULE:ThemeSchedule={enabled:false,dayStart:'07:00',nightStart:'19:00',dayTheme:'zeus',nightTheme:'nyx'};
export function validateThemeSchedule(value:unknown):ThemeSchedule{
  const v=value as Partial<ThemeSchedule>|null;
  const time=(text:unknown)=>typeof text==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(text);
  if(!v||typeof v.enabled!=='boolean'||!time(v.dayStart)||!time(v.nightStart)||v.dayStart===v.nightStart||!isThemeId(v.dayTheme)||!isThemeId(v.nightTheme))throw Error('낮과 밤의 시작 시각 및 테마를 확인하세요.');
  return {enabled:v.enabled,dayStart:v.dayStart!,nightStart:v.nightStart!,dayTheme:v.dayTheme,nightTheme:v.nightTheme};
}
export function scheduledTheme(manual:ThemeId,schedule:ThemeSchedule,now=new Date()):ThemeId{
  if(!schedule.enabled)return manual;
  const minute=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
  const day=minute(schedule.dayStart),night=minute(schedule.nightStart),current=now.getHours()*60+now.getMinutes();
  return (day<night?current>=day&&current<night:current>=day||current<night)?schedule.dayTheme:schedule.nightTheme;
}

/** Device-local preference; queued writes also participate in save-and-quit. */
export function createThemeScheduleSettings(storage:{read:()=>Promise<unknown>;write:(value:ThemeSchedule)=>Promise<void>}){
  let state={schedule:{...DEFAULT_THEME_SCHEDULE},error:''},committed=state.schedule,initialized=false,revision=0,queue=Promise.resolve();
  const listeners=new Set<(value:typeof state)=>void>();
  const publish=(value:typeof state)=>{state=value;listeners.forEach(listener=>listener(state));};
  const initialize=()=>{
    if(initialized)return queue;initialized=true;const request=revision;
    queue=queue.then(async()=>{try{
      const saved=await storage.read();committed=saved==null?{...DEFAULT_THEME_SCHEDULE}:validateThemeSchedule(typeof saved==='string'?JSON.parse(saved):saved);
      if(request===revision)publish({schedule:committed,error:''});
    }catch{if(request===revision)publish({...state,error:'자동 테마 설정을 불러오지 못했습니다.'});}});
    return queue;
  };
  const setSchedule=(value:ThemeSchedule)=>{
    const next=validateThemeSchedule(value);void initialize();const request=++revision;publish({schedule:next,error:''});
    queue=queue.then(async()=>{try{await storage.write(next);committed=next;}catch{if(request===revision)publish({schedule:committed,error:'자동 테마 설정을 저장하지 못했습니다. 다시 시도해 주세요.'});}});
    return queue;
  };
  return {initialize,setSchedule,getState:()=>state,subscribe:(listener:(value:typeof state)=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};},flush:async()=>{let observed;do{observed=queue;await observed;}while(observed!==queue);}};
}
