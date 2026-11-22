import {formatCalendarDate, formatCalendarWeekday} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import {localeTag, t as tr} from './i18n';
import type {SavedStudyPlan} from './studyPlan';
import {minuteLabel,validTimeRange} from './timetable';
import type {Category, Section, Task} from './types';
import './study-plan.css';

type StudyTaskActions = {
  categories: Category[];
  sections: Section[];
  busy: boolean;
  onOpenTask: (id: string) => void;
  onToggleTask: (task: Task) => void;
};

export function studyDestination(categoryId: string, sectionId: string | null, categories: Category[], sections: Section[]): string {
  const category = categoryId === 'inbox' ? tr('수집함') : categories.find(project => project.id === categoryId)?.name;
  const group = sectionId ? sections.find(section => section.id === sectionId)?.name : null;
  return [category, group].filter(Boolean).join(' / ');
}

export function StudyTaskList({tasks, categories, sections, busy, onOpenTask, onToggleTask}: StudyTaskActions & {tasks: Task[]}) {
  const display = useCalendarDateDisplay();
  const language = localeTag();
  return <ul className="study-task-list">
    {tasks.map(task => <li key={task.id} className="study-task" data-study-task={task.id}>
      <input type="checkbox" checked={!!task.completedAt} disabled={busy} aria-label={tr(task.completedAt ? '{0} 완료 해제' : '{0} 완료', task.title)} onChange={() => onToggleTask(task)}/>
      <div className="study-task-schedule">
        {task.scheduledDate ? <time dateTime={task.scheduledDate}>
          {formatCalendarDate(task.scheduledDate, display.format, language)} {formatCalendarWeekday(task.scheduledDate, display.weekday, language)}
        </time> : <span>{tr('예정일 없음')}</span>}
        {validTimeRange(task.scheduledStartMinute, task.scheduledEndMinute) &&
          <span>{minuteLabel(task.scheduledStartMinute!)}–{minuteLabel(task.scheduledEndMinute!)}</span>}
      </div>
      <button type="button" className="study-task-title" onClick={() => onOpenTask(task.id)}>{task.title}</button>
      <span className="study-task-destination">{studyDestination(task.categoryId, task.sectionId, categories, sections)}</span>
    </li>)}
  </ul>;
}

export function StudyPlanView({plans, ...actions}: StudyTaskActions & {plans: SavedStudyPlan[]}) {
  const display = useCalendarDateDisplay();
  if (!plans.length) return <div className="empty-state"><p>{tr('저장된 공부 계획이 없습니다.')}</p></div>;
  return <div className="study-plans">
    {plans.map(plan => <section key={plan.id} className="study-plan-card" aria-labelledby={plan.id}>
      <header className="study-plan-card-heading">
        <div>
          <h2 id={plan.id}>{plan.name}</h2>
          {plan.exam && <button type="button" className="text-button study-exam-link" onClick={() => actions.onOpenTask(plan.exam!.id)}>
            {plan.exam.deadlineDate ? tr('시험일 {0}', formatCalendarDate(plan.exam.deadlineDate, display.format, localeTag())) : plan.exam.title}
          </button>}
        </div>
        <span>{tr('{0}/{1}회 완료', plan.sessions.filter(task => task.completedAt).length, plan.sessions.length)}</span>
      </header>
      <StudyTaskList tasks={plan.sessions} {...actions}/>
    </section>)}
  </div>;
}
