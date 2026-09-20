import {dayDifference} from './domain';

export function DeadlineBadge({date,today}:{date:string;today:string}){
  const days=dayDifference(date,today);
  const label=days===-1?'어제':days===0?'오늘':days===1?'내일':days>=2&&days<=7?`${days}일 후`:date;
  return <time dateTime={date} className={`deadline-badge ${days<0?'overdue':''}`} title={`마감일: ${date}`} aria-label={`마감일 ${label} (${date})`}>{label}</time>;
}
