import {Fragment, type CSSProperties} from 'react';
import {formatCalendarDate, type CalendarDateFormat} from './calendarDates';
import {ddayCalendarLabel} from './ddayCalendarModel';
import {localeTag, t as tr} from './i18n';
import type {CategoryOrderMode} from './categoryOrder';
import {projectDeadlineAxis, projectDeadlines} from './projectDeadlinesModel';
import {resolvedProjectColor} from './projectLifecycle';
import type {Snapshot} from './types';
import './project-deadlines.css';

type Props = {
  data: Snapshot;
  today: string;
  order: CategoryOrderMode;
  dateFormat: CalendarDateFormat;
  matchingProjects?: ReadonlySet<string>;
  navigationDisabled: boolean;
  onOpenProject: (id: string) => void;
  onOpenDeadline: (id: string) => void;
};

export function ProjectDeadlines({data, today, order, dateFormat, matchingProjects, navigationDisabled, onOpenProject, onOpenDeadline}: Props) {
  const projects = projectDeadlines(data, today, order, matchingProjects);
  if (!projects.length) {
    return <div className="empty-state"><h2>{tr(matchingProjects ? '일치하는 프로젝트가 없어요' : '진행 중인 프로젝트가 없어요')}</h2></div>;
  }

  const days = projects.flatMap(project => project.days === null ? [] : [project.days]);
  const axis = projectDeadlineAxis(days);
  const todayPosition = axis.position(0);
  const numbers = new Intl.NumberFormat(localeTag(), {signDisplay: 'always'});
  const columns = `${days.length ? '6.5rem ' : ''}repeat(${projects.length}, minmax(9.5rem, 1fr))`;

  return <section className="project-deadlines" aria-label={tr('프로젝트 마감일')}>
    <p className="project-deadlines-note">{tr('프로젝트마다 남은 할 일의 가장 늦은 마감일을 표시합니다.')}</p>
    <div className="project-deadlines-scroll" role="region" aria-label={tr('프로젝트 마감일 비교')} tabIndex={0}>
      <div className="project-deadlines-grid" style={{gridTemplateColumns: columns}}>
        {days.length > 0 && <>
          <div className="project-deadlines-axis-title" style={{gridColumn: 1, gridRow: 1}}>{tr('오늘 기준 (일)')}</div>
          <div className="project-deadlines-axis" style={{gridColumn: 1, gridRow: 2}}>
            {axis.ticks.map(day => <span className={day === 0 ? 'is-today' : undefined} key={day} style={{top: `${axis.position(day)}%`}}>
              {day === 0 ? tr('오늘') : numbers.format(day)}
            </span>)}
          </div>
          <div className="project-deadlines-gridlines" style={{gridColumn: '2 / -1', gridRow: 2}} aria-hidden="true">
            {axis.ticks.map(day => <span className={day === 0 ? 'is-today' : undefined} key={day} style={{top: `${axis.position(day)}%`}}/>)}
          </div>
        </>}
        {projects.map(({category, remaining, deadline, days: daysUntilDeadline}, index) => {
          const gridColumn = index + (days.length ? 2 : 1);
          const color = {'--project-deadline-color': resolvedProjectColor(category).hex} as CSSProperties;
          const date = deadline && formatCalendarDate(deadline.deadlineDate, dateFormat, localeTag());
          const position = daysUntilDeadline === null ? null : axis.position(daysUntilDeadline);
          return <Fragment key={category.id}>
            <div className="project-deadlines-heading" style={{...color, gridColumn, gridRow: 1}} data-deadline-project={category.id}>
              <button type="button" disabled={navigationDisabled} onClick={() => onOpenProject(category.id)}>{category.name}</button>
              <span>{tr('남은 할 일 {0}개', remaining)}</span>
              {deadline ? <time dateTime={deadline.deadlineDate}>{date}</time> : <span>{tr('마감일 없음')}</span>}
            </div>
            {position !== null && deadline && <div className={`project-deadlines-lane${position < todayPosition ? ' is-overdue' : ''}`} style={{...color, gridColumn, gridRow: 2}}>
              <div className="project-deadlines-bar" aria-hidden="true" style={{top: `${Math.min(position, todayPosition)}%`, height: `${Math.abs(position - todayPosition)}%`}}/>
              <button className="project-deadlines-marker" type="button"
                style={{top: `${position}%`}}
                aria-label={tr('{0} · {1} · 마감일 {2} 자세히', category.name, deadline.title, date)}
                title={deadline.title} onClick={() => onOpenDeadline(deadline.id)}>
                {ddayCalendarLabel(deadline.deadlineDate, today)}
              </button>
            </div>}
          </Fragment>;
        })}
      </div>
    </div>
  </section>;
}
