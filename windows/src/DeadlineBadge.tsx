import {t as tr,localeTag} from './i18n';
import {dayDifference} from './domain';

export function DeadlineBadge({date,today}:{date:string;today:string}){
  const days=dayDifference(date,today);
  const label=days===-1?tr("어제"):days===0?tr("오늘"):days===1?tr("내일"):days>=2&&days<=7?tr("{0}일 후", days):date;
  return <time dateTime={date} className={`deadline-badge ${days<0?'overdue':''}`} title={tr("마감일: {0}", date)} aria-label={tr("마감일 {0} ({1})", label, date)}>{label}</time>;
}
