import {useSyncExternalStore} from 'react';
import {DEFAULT_CALENDAR_DATE_DISPLAY,validCalendarDateFormat,validCalendarWeekday,type CalendarDateDisplay} from './calendarDates';

export const CALENDAR_DATE_DISPLAY_KEY='slate.calendar.dateDisplay.v1';
type Store=Pick<Storage,'getItem'|'setItem'>;
type State=CalendarDateDisplay&{error:string};
/** Synchronous, device-local presentation settings: no bridge, Keychain or task writes. */
export function createCalendarDatePreferences(storage:()=>Store|undefined){
  let state:State={...DEFAULT_CALENDAR_DATE_DISPLAY,error:''};
  try{
    const raw=storage()?.getItem(CALENDAR_DATE_DISPLAY_KEY);
    if(raw){const saved:unknown=JSON.parse(raw);if(saved&&typeof saved==='object'&&'version' in saved&&saved.version===1){const value=saved as Record<string,unknown>;state={format:validCalendarDateFormat(value.format)?value.format:'locale',weekday:validCalendarWeekday(value.weekday)?value.weekday:'long',error:''};}}
  }catch{state.error='저장된 날짜 표시 설정을 불러오지 못해 기본 설정을 사용합니다.';}
  const listeners=new Set<()=>void>(),publish=(next:State)=>{state=next;listeners.forEach(listener=>listener());};
  return {
    getSnapshot:()=>state,
    subscribe:(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};},
    setDisplay:(patch:Partial<CalendarDateDisplay>)=>{
      const next={format:patch.format??state.format,weekday:patch.weekday??state.weekday};if(!validCalendarDateFormat(next.format)||!validCalendarWeekday(next.weekday))return false;
      try{const store=storage();if(!store)throw new Error('Unavailable storage');store.setItem(CALENDAR_DATE_DISPLAY_KEY,JSON.stringify({version:1,...next}));publish({...next,error:''});return true;}
      catch{publish({...state,error:'날짜 표시 설정을 저장하지 못해 이전 설정을 유지합니다.'});return false;}
    },
  };
}
const settings=createCalendarDatePreferences(()=>typeof window==='undefined'?undefined:window.localStorage);
export function useCalendarDateDisplay(){return {...useSyncExternalStore(settings.subscribe,settings.getSnapshot,settings.getSnapshot),setDisplay:settings.setDisplay};}
