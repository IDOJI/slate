import {t as tr} from './i18n';
import {ddayRangeEnd,validRangeDate,type DdayRange} from './ddayRange';
export function DdayRangeControl({range,today,hiddenCount,onChange}:{range:DdayRange;today:string;hiddenCount:number;onChange:(range:DdayRange)=>void}){
 const end=ddayRangeEnd(range,today);
 return <div className="dday-range-control"><label>{tr('보기 기간')}<select aria-label={tr('D-Day 보기 기간')} value={range.mode} onChange={e=>onChange({...range,mode:e.target.value as DdayRange['mode'],until:range.mode==='custom'?range.until:end??range.until})}>
  <option value="all">{tr('전체 기간')}</option><option value="30">{tr('앞으로 30일')}</option><option value="90">{tr('앞으로 90일')}</option><option value="365">{tr('앞으로 1년')}</option><option value="custom">{tr('날짜 지정')}</option>
 </select></label>{range.mode==='custom'&&<input type="date" aria-label={tr('D-Day 종료 날짜')} min={today} value={range.until} onChange={e=>{if(validRangeDate(e.target.value)&&e.target.value>=today)onChange({...range,until:e.target.value});}}/>}
 {range.mode!=='all'&&<small>{tr('범위 밖 {0}개',hiddenCount)}</small>}</div>;
}
