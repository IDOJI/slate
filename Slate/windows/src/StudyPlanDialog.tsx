import {useEffect, useRef, useState, type FormEvent} from 'react';
import {formatCalendarDate, formatCalendarWeekday} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import {dateKey} from './domain';
import {localeTag, t as tr, weekdayLabels} from './i18n';
import {
  STUDY_UNITS, previewStudyPlan, studyPlanOverlaps, studyProjects, studyGroups, type StudySession, type StudySubject,
} from './studyPlan';
import {minuteLabel} from './timetable';
import type {Category, Section} from './types';
import {V2Dialog} from './V2Dialog';
import {studyDestination} from './StudyPlanView';
import './study-plan.css';

function newSubject(startDate: string, categoryId: string): StudySubject & {id: string} {
  return {
    id: crypto.randomUUID(), name: '', categoryId, sectionId: null, unit: '쪽', first: '1', last: '',
    startDate, examDate: '', weekdays: [1, 2, 3, 4, 5], startTime: '19:00', duration: '60',
  };
}

export function studySessionTitle(session: StudySession): string {
  const range = session.first === session.last ? String(session.first) : `${session.first}–${session.last}`;
  return tr('{0} · {1} {2}', session.name, range, tr(session.unit));
}

export function StudyPlanDialog({date, defaultProject, categories, sections, onSave, onClose}: {
  date: string;
  defaultProject: string;
  categories: Category[];
  sections: Section[];
  onSave: (sessions: StudySession[]) => Promise<void>;
  onClose: () => void;
}) {
  const startDate = date < dateKey() ? dateKey() : date;
  const projects = studyProjects(categories);
  const [subjects, setSubjects] = useState(() => [newSubject(startDate, defaultProject)]);
  const [preview, setPreview] = useState<StudySession[] | null>(null);
  const [error, setError] = useState<{text: string; subject?: number} | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const editForm = useRef<HTMLFormElement>(null);
  const editingAgain = useRef(false);
  const display = useCalendarDateDisplay();
  const weekdays = weekdayLabels(true);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
    else if (editingAgain.current) editForm.current?.querySelector('input')?.focus();
  }, [preview]);

  function patchSubject(id: string, patch: Partial<StudySubject>) {
    setSubjects(current => current.map(subject => subject.id === id ? {...subject, ...patch} : subject));
    setError(null);
  }

  function showPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = previewStudyPlan(subjects, dateKey(), projects, sections);
    if ('error' in result) {
      setError({text: result.error, subject: result.subject});
      editForm.current?.querySelectorAll('fieldset.study-subject')[result.subject ?? 0]?.querySelector('input')?.focus();
    } else {
      setError(null);
      setPreview(result.sessions);
    }
  }

  async function save() {
    if (!preview?.length || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      await onSave(preview);
      onClose();
    } catch (cause) {
      setError({text: cause instanceof Error ? cause.message : String(cause)});
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <V2Dialog title={tr('새 공부 계획')} onClose={onClose} busy={busy} className="study-plan-dialog">
    {preview ? <section aria-labelledby="study-preview-heading">
      <div className="study-preview-heading">
        <h3 id="study-preview-heading" ref={previewHeading} tabIndex={-1}>{tr('날짜별 분량')}</h3>
        <span>{tr('시간 블록 {0}개', preview.length)}</span>
      </div>
      {studyPlanOverlaps(preview) && <p className="study-plan-note">{tr('이 계획의 일부 공부 시간이 겹칩니다.')}</p>}
      <div className="study-preview-scroll" tabIndex={0} aria-label={tr('날짜별 분량')}>
        <table>
          <thead><tr><th scope="col">{tr('날짜')}</th><th scope="col">{tr('시간')}</th><th scope="col">{tr('공부 범위')}</th><th scope="col">{tr('분량')}</th><th scope="col">{tr('소속')}</th></tr></thead>
          <tbody>{preview.map(session => <tr key={session.id}>
            <td>{formatCalendarDate(session.date, display.format, localeTag())} {formatCalendarWeekday(session.date, display.weekday, localeTag())}</td>
            <td>{minuteLabel(session.start)}–{minuteLabel(session.end)}</td>
            <td>{studySessionTitle(session)}</td>
            <td>{tr('{0} {1}', session.last - session.first + 1, tr(session.unit))}</td>
            <td>{studyDestination(session.categoryId, session.sectionId, categories, sections)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {error && <p className="inline-error" role="alert">{tr(error.text)}</p>}
      <div className="button-row">
        <button type="button" className="secondary" disabled={busy} onClick={() => {editingAgain.current = true; setPreview(null); setError(null);}}>{tr('수정')}</button>
        <button type="button" className="primary" disabled={busy} onClick={() => void save()}>{busy ? tr('저장 중…') : tr('계획 저장')}</button>
      </div>
    </section> : <form ref={editForm} onSubmit={showPreview} noValidate>
      <p className="study-plan-note">{tr('시험 전날까지 선택한 요일에 분량을 고르게 나눕니다.')}</p>
      {subjects.map((subject, index) => {
        const groups = studyGroups(sections, subject.categoryId);
        return <fieldset className="study-subject" key={subject.id}>
        <legend>{tr('과목 {0}', index + 1)}</legend>
        <div className="study-subject-fields">
          <label className="study-field-wide">{tr('과목 이름')}<input type="text" maxLength={160} value={subject.name} onChange={e => patchSubject(subject.id, {name: e.target.value})}/></label>
          <label className="study-field-wide">{tr('프로젝트')}<select aria-label={tr('프로젝트')} value={subject.categoryId} onChange={e => patchSubject(subject.id, {categoryId: e.target.value, sectionId: null})}>
            {!projects.some(project => project.id === subject.categoryId) && <option value={subject.categoryId} disabled>{tr('프로젝트를 찾을 수 없습니다.')}</option>}
            {projects.map(project => <option key={project.id} value={project.id}>{project.id === 'inbox' ? tr('수집함') : project.name}</option>)}
          </select></label>
          <label className="study-field-wide">{tr('그룹')}<select aria-label={tr('그룹')} value={subject.sectionId ?? ''} onChange={e => patchSubject(subject.id, {sectionId: e.target.value || null})}>
            <option value="">{tr('목록 없음')}</option>
            {subject.sectionId && !groups.some(group => group.id === subject.sectionId) && <option value={subject.sectionId} disabled>{tr('선택한 프로젝트에서 그룹을 찾을 수 없습니다.')}</option>}
            {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select></label>
          <label>{tr('시작 번호')}<input type="number" min="1" step="1" value={subject.first} onChange={e => patchSubject(subject.id, {first: e.target.value})}/></label>
          <label>{tr('끝 번호')}<input type="number" min="1" step="1" value={subject.last} onChange={e => patchSubject(subject.id, {last: e.target.value})}/></label>
          <label className="study-field-wide">{tr('분량 단위')}<select aria-label={tr('분량 단위')} value={subject.unit} onChange={e => patchSubject(subject.id, {unit: STUDY_UNITS[e.target.selectedIndex]})}>
            {STUDY_UNITS.map(unit => <option key={unit} value={unit}>{tr(unit)}</option>)}
          </select></label>
          <label className="study-field-wide">{tr('시작일')}<input type="date" min={dateKey()} value={subject.startDate} onChange={e => patchSubject(subject.id, {startDate: e.target.value})}/></label>
          <label className="study-field-wide">{tr('시험일')}<input type="date" value={subject.examDate} onChange={e => patchSubject(subject.id, {examDate: e.target.value})}/></label>
          <label className="study-field-wide">{tr('시작 시각')}<input type="time" value={subject.startTime} onChange={e => patchSubject(subject.id, {startTime: e.target.value})}/></label>
          <label className="study-field-wide">{tr('소요 시간(분)')}<input type="number" min="1" step="1" max="1440" value={subject.duration} onChange={e => patchSubject(subject.id, {duration: e.target.value})}/></label>
        </div>
        <div className="study-weekdays" role="group" aria-label={tr('공부할 요일')}>
          <span>{tr('공부할 요일')}</span>
          {[1, 2, 3, 4, 5, 6, 0].map((day, index) => <button key={day} type="button" aria-pressed={subject.weekdays.includes(day)} onClick={() => patchSubject(subject.id, {
            weekdays: subject.weekdays.includes(day) ? subject.weekdays.filter(value => value !== day) : [...subject.weekdays, day],
          })}>{weekdays[index]}</button>)}
        </div>
        {error?.subject === index && <p className="inline-error" role="alert">{tr(error.text)}</p>}
        {subjects.length > 1 && <button type="button" className="text-button study-subject-remove" onClick={() => {
          setSubjects(current => current.filter(item => item.id !== subject.id));
          setError(null);
        }}>{tr('과목 제거')}</button>}
      </fieldset>;})}
      <div className="button-row study-plan-actions">
        <button type="button" className="secondary" onClick={() => {
          setSubjects(current => [...current, newSubject(startDate, defaultProject)]);
          setError(null);
          requestAnimationFrame(() => editForm.current?.querySelector<HTMLInputElement>('fieldset.study-subject:last-of-type input')?.focus());
        }}>{tr('과목 추가')}</button>
        <button type="submit" className="primary">{tr('미리보기')}</button>
      </div>
    </form>}
  </V2Dialog>;
}
