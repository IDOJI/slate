import {t as tr,localeTag} from './i18n';
import {dateKey} from './domain';
import {calendarDateLabel,formatCalendarDate,type CalendarDateFormat,type CalendarWeekday} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import './calendar-date-settings.css';

export function CalendarDateSettings(){
  const {format,weekday,error,setDisplay}=useCalendarDateDisplay(),today=dateKey(),locale=localeTag();
  return <section className="settings-section calendar-date-settings" aria-label={tr('날짜 표시')}><h3>{tr('날짜 표시')}</h3>
    <label htmlFor="calendar-date-format">{tr('날짜 형식')}</label><select id="calendar-date-format" value={format} onChange={event=>setDisplay({format:event.target.value as CalendarDateFormat})}>
      <option value="locale">{tr('언어에 맞게')} · {formatCalendarDate(today,'locale',locale)}</option>
      <option value="yyyy-mm-dd">YYYY-MM-DD · {formatCalendarDate(today,'yyyy-mm-dd',locale)}</option>
      <option value="mm-dd-yyyy">MM-DD-YYYY · {formatCalendarDate(today,'mm-dd-yyyy',locale)}</option>
      <option value="dd-mm-yyyy">DD-MM-YYYY · {formatCalendarDate(today,'dd-mm-yyyy',locale)}</option>
    </select>
    <label htmlFor="calendar-weekday-format">{tr('요일 표시')}</label><select id="calendar-weekday-format" value={weekday} onChange={event=>setDisplay({weekday:event.target.value as CalendarWeekday})}><option value="long">{tr('전체 이름')}</option><option value="short">{tr('짧은 이름')}</option></select>
    <p className="calendar-date-preview" aria-label={tr('날짜 표시 미리보기')}><small>{tr('미리보기')}</small><time dateTime={today}>{calendarDateLabel(today,{format,weekday},locale)}</time></p>
    <p className="hint">{tr('시간표·캘린더·D-Day의 날짜 표시만 바뀝니다. 저장된 날짜와 동기화 데이터는 그대로 유지됩니다. 이 기기에만 적용됩니다.')}</p>
    {error&&<p className="inline-error" role="alert">{tr(error)}</p>}
  </section>;
}
