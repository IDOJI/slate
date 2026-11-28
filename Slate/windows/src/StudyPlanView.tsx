import {formatCalendarDate, formatCalendarWeekday} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import {localeTag, t as tr} from './i18n';
import type {SavedStudyPlan} from './studyPlan';
import {minuteLabel,validTimeRange} from './timetable';
import {parseTaskNotes} from './subtasks';
import type {Category, Section, Task} from './types';
import './study-plan.css';

type StudyTaskActions = {
  categories: Category[];
  sections: Section[];
  busy: boolean;
  onOpenTask: (id: string) => void;
  onToggleTask: (task: Task) => void;
  onToggleSubtask?: (task: Task, id: string) => void;
  materialFor?: (id: string) => string | undefined;
  onOpenMaterial?: (id: string) => void;
  onSchedule?: (task: Task) => void;
};

export function studyDestination(categoryId: string, sectionId: string | null, categories: Category[], sections: Section[]): string {
  const category = categoryId === 'inbox' ? tr('수집함') : categories.find(project => project.id === categoryId)?.name;
  const group = sectionId ? sections.find(section => section.id === sectionId)?.name : null;
  return [category, group].filter(Boolean).join(' / ');
}

export function StudyTaskList({tasks, categories, sections, busy, onOpenTask, onToggleTask, onToggleSubtask, materialFor, onOpenMaterial, onSchedule}: StudyTaskActions & {tasks: Task[]}) {
  const display = useCalendarDateDisplay();
  const language = localeTag();
  return <ul className="study-task-list">
    {tasks.map(task => {
      const chapters = parseTaskNotes(task.notes).subtasks;
      const material = materialFor?.(task.id);
      return <li key={task.id} className="study-task" data-study-task={task.id}>
      <input type="checkbox" checked={!!task.completedAt} disabled={busy} aria-label={tr(task.completedAt ? '{0} 완료 해제' : '{0} 완료', task.title)} onChange={() => onToggleTask(task)}/>
      <div className="study-task-schedule">
        {task.scheduledDate ? <time dateTime={task.scheduledDate}>
          {formatCalendarDate(task.scheduledDate, display.format, language)} {formatCalendarWeekday(task.scheduledDate, display.weekday, language)}
        </time> : <span>{tr('예정일 없음')}</span>}
        {validTimeRange(task.scheduledStartMinute, task.scheduledEndMinute) &&
          <span>{minuteLabel(task.scheduledStartMinute!)}–{minuteLabel(task.scheduledEndMinute!)}</span>}
      </div>
      <div className="study-task-content">
        <button type="button" className="study-task-title" onClick={() => onOpenTask(task.id)}>{task.title}</button>
        {chapters.length > 0 && <details className="study-chapters">
          <summary>{tr('챕터 {0}/{1}',chapters.filter(item => item.completed).length,chapters.length)}</summary>
          <ul>{chapters.map(item => <li key={item.id}><label>
            <input type="checkbox" checked={item.completed} disabled={busy || !onToggleSubtask}
              onChange={() => onToggleSubtask?.(task, item.id)}/> {item.title}
          </label>{item.completed && item.studyCheck?.status === 'skipped' && <small className="study-skipped">{tr('해당 없음')}</small>}</li>)}</ul>
        </details>}
        {material && onOpenMaterial && <button type="button" className="text-button study-material-open" onClick={() => onOpenMaterial(material)}>{tr('Daily Study에서 자료 열기')}</button>}
        {onSchedule && task.id.startsWith('study_stage_') && <button type="button" className="text-button study-material-open" disabled={busy} onClick={() => onSchedule(task)}>{tr('분량 배정')}</button>}
      </div>
      <span className="study-task-destination">{studyDestination(task.categoryId, task.sectionId, categories, sections)}</span>
    </li>;})}
  </ul>;
}

export function StudyPlanView({plans, today, onAdd, onAssign, ...actions}: StudyTaskActions & {
  plans: SavedStudyPlan[]; today: string;
  onAdd: (plan: SavedStudyPlan) => void; onAssign: (task: Task, exam: Task) => void;
}) {
  const display = useCalendarDateDisplay();
  if (!plans.length) return <div className="empty-state"><p>{tr('저장된 공부 계획이 없습니다.')}</p></div>;
  return <div className="study-plans">
    {plans.map(plan => {
      const exam = plan.exam;
      const canSchedule = exam?.deadlineDate && exam.deadlineDate > today;
      return <section key={plan.id} className="study-plan-card" aria-labelledby={plan.id}>
      <header className="study-plan-card-heading">
        <div>
          <h2 id={plan.id}>{plan.exam?.title ?? plan.name}</h2>
          {plan.exam && <button type="button" className="text-button study-exam-link" onClick={() => actions.onOpenTask(plan.exam!.id)}>
            {plan.exam.deadlineDate ? tr('시험일 {0}', formatCalendarDate(plan.exam.deadlineDate, display.format, localeTag())) : plan.exam.title}
          </button>}
        </div>
        <div>
          <span>{tr('{0}/{1}회 완료', plan.sessions.filter(task => task.completedAt).length, plan.sessions.length)}</span>
          {canSchedule && <button type="button" className="text-button" disabled={actions.busy} onClick={() => onAdd(plan)}>{tr('+ 공부 추가')}</button>}
        </div>
      </header>
      <StudyTaskList tasks={plan.sessions} {...actions} onSchedule={canSchedule ? task => onAssign(task, exam) : undefined}/>
    </section>;})}
  </div>;
}
