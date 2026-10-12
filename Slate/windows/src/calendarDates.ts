import {dateKey} from './domain';

export const CALENDAR_DATE_FORMATS=['locale','yyyy-mm-dd','mm-dd-yyyy','dd-mm-yyyy'] as const;
export type CalendarDateFormat=typeof CALENDAR_DATE_FORMATS[number];
export type CalendarWeekday='long'|'short';
export type CalendarDateDisplay={format:CalendarDateFormat;weekday:CalendarWeekday};
export const DEFAULT_CALENDAR_DATE_DISPLAY:CalendarDateDisplay={format:'locale',weekday:'long'};
export const validCalendarDateFormat=(value:unknown):value is CalendarDateFormat=>CALENDAR_DATE_FORMATS.some(format=>format===value);
export const validCalendarWeekday=(value:unknown):value is CalendarWeekday=>value==='long'||value==='short';
function localDay(day:string){const date=new Date(`${day}T12:00:00`);return /^\d{4}-\d{2}-\d{2}$/.test(day)&&!Number.isNaN(date.getTime())&&dateKey(date)===day?date:null;}
export function formatCalendarDate(day:string,format:CalendarDateFormat,locale:string):string{
  const date=localDay(day);if(!date)return '—';
  const [year,month,number]=day.split('-');
  if(format==='yyyy-mm-dd')return `${year}-${month}-${number}`;
  if(format==='mm-dd-yyyy')return `${month}-${number}-${year}`;
  if(format==='dd-mm-yyyy')return `${number}-${month}-${year}`;
  return date.toLocaleDateString(locale,{year:'numeric',month:'2-digit',day:'2-digit'});
}
export function formatCalendarWeekday(day:string,weekday:CalendarWeekday,locale:string):string{return localDay(day)?.toLocaleDateString(locale,{weekday})??'—';}
export function calendarDateLabel(day:string,display:CalendarDateDisplay,locale:string):string{return `${formatCalendarDate(day,display.format,locale)} ${formatCalendarWeekday(day,display.weekday,locale)}`;}
