import {useRef, useState, type ClipboardEvent, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {t as tr, weekdayLabels} from './i18n';
import {readRoutine, saveRoutine, type Routine} from './routines';
import type {Change, Snapshot, Task} from './types';
import {V2Dialog} from './V2Dialog';

type Props = {
  task: Task | null;
  mutate: (prepare: (snapshot: Snapshot) => Change[]) => Promise<void>;
  onClose: () => void;
};

export function RoutineEditor({task, mutate, onClose}: Props) {
  const [initial] = useState(() => task && readRoutine(task));
  const [title, setTitle] = useState(task?.title ?? '');
  const [frequency, setFrequency] = useState<Routine['frequency']>(initial?.frequency ?? 'daily');
  const [weekdays, setWeekdays] = useState(initial?.weekdays ?? [1]);
  const [steps, setSteps] = useState(initial?.steps ?? []);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const composer = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const days = weekdayLabels();

  function includePending() {
    return pending.trim() ? [...steps, {id: crypto.randomUUID(), title: pending.trim()}] : steps;
  }

  function add() {
    if (!pending.trim() || steps.length >= 50) return;
    setError('');
    setSteps(includePending());
    setPending('');
    if (steps.length === 49) focusStep(49);
    else composer.current?.focus();
  }

  function focusStep(index: number) {
    requestAnimationFrame(() => (list.current?.querySelectorAll('input')[index] ?? composer.current)?.focus());
  }

  function move(index: number, offset: number) {
    const next = [...steps];
    const [moved] = next.splice(index, 1);
    next.splice(index + offset, 0, moved);
    setSteps(next);
    focusStep(index + offset);
  }

  function pasteSteps(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData('text/plain');
    if (!/[\r\n]/.test(text)) return;
    event.preventDefault();
    const input = event.currentTarget;
    const start = input.selectionStart ?? pending.length;
    const end = input.selectionEnd ?? start;
    const names = (pending.slice(0, start) + text + pending.slice(end)).split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
    if (steps.length + names.length > 50 || names.some(name => name.length > 200)) {
      setError('단계는 1~50개, 이름은 각 1~200자로 입력해 주세요.');
      return;
    }
    setSteps([...steps, ...names.map(title => ({id: crypto.randomUUID(), title}))]);
    setError('');
    setPending('');
    if (steps.length + names.length === 50) focusStep(49);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving.current) return;
    const rows = includePending();
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await mutate(data => saveRoutine(data, task?.id ?? null, title, frequency, weekdays, rows, task ?? undefined));
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return createPortal(<V2Dialog title={task ? tr('루틴 수정') : tr('새 루틴')} className="routine-editor" busy={busy} onClose={onClose}>
    <form onSubmit={save} onChange={() => setError('')} onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) event.stopPropagation();
    }}>
      <fieldset className="routine-editor-body" disabled={busy}>
        <label className="routine-name">{tr('루틴 이름')}
          <input value={title} required maxLength={200} onChange={event => setTitle(event.target.value)} placeholder={tr('예: 운동')}/>
        </label>
        <div className="routine-schedule">
          <span id="routine-frequency-label">{tr('반복')}</span>
          <div className="routine-frequency" role="group" aria-labelledby="routine-frequency-label">
            {(['daily','weekly'] as const).map(value => <button type="button" key={value} aria-pressed={frequency === value}
              onClick={() => {setFrequency(value); setError('');}}>{value === 'daily' ? tr('매일') : tr('요일 선택')}</button>)}
          </div>
        </div>
        {frequency === 'weekly' && <div className="routine-weekdays" role="group" aria-label={tr('반복할 요일')}>
          {[1,2,3,4,5,6,0].map(day => <button key={day} type="button" aria-label={tr('{0}요일 반복',days[day])}
            aria-pressed={weekdays.includes(day)} onClick={() => {
              setWeekdays(current => current.includes(day) ? current.filter(value => value !== day) : [...current, day]);
              setError('');
            }}>{days[day]}</button>)}
        </div>}
        <section className="routine-editor-steps" aria-labelledby="routine-steps-heading">
          <h3 id="routine-steps-heading">{tr('루틴 단계')}</h3>
          <ol ref={list}>
            {steps.map((step,index) => <li key={step.id}>
              <span className="routine-position" aria-hidden="true">{index + 1}</span>
              <input aria-label={tr('단계 {0}',index + 1)} required maxLength={200} value={step.title}
                onChange={event => setSteps(steps.map(row => row.id === step.id ? {...row,title:event.target.value} : row))}
                onKeyDown={event => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                  event.preventDefault();
                  if (!event.repeat) focusStep(index + 1);
                }}/>
              <div className="routine-row-actions">
                {steps.length > 1 && <>
                  <button type="button" aria-label={tr('단계 {0} 위로 이동',index + 1)} title={tr('위로 이동')}
                    disabled={index === 0} onClick={() => move(index,-1)}>↑</button>
                  <button type="button" aria-label={tr('단계 {0} 아래로 이동',index + 1)} title={tr('아래로 이동')}
                    disabled={index === steps.length - 1} onClick={() => move(index,1)}>↓</button>
                </>}
                <button type="button" aria-label={tr('단계 {0} 삭제',index + 1)} title={tr('삭제')} onClick={() => {
                  setSteps(steps.filter(row => row.id !== step.id));
                  focusStep(index);
                }}>×</button>
              </div>
            </li>)}
          </ol>
          {steps.length < 50 && <div className="routine-step-composer">
            <span aria-hidden="true">+</span>
            <input ref={composer} aria-label={tr('새 단계')} placeholder={tr('단계 추가…')} maxLength={200}
              value={pending} onPaste={pasteSteps} required={!steps.length} onChange={event => setPending(event.target.value)}
              onKeyDown={event => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                event.preventDefault();
                if (!event.repeat) add();
              }}/>
            <button type="button" disabled={!pending.trim()} onClick={add}>{tr('추가')}</button>
          </div>}
        </section>
      </fieldset>
      {error && <p className="inline-error" role="alert">{tr(error)}</p>}
      <footer className="routine-editor-footer">
        <button type="button" className="text-button" disabled={busy} onClick={onClose}>{tr('취소')}</button>
        <button type="submit" className="primary" disabled={busy}>{busy ? tr('저장 중…') : tr('루틴 저장')}</button>
      </footer>
    </form>
  </V2Dialog>, document.body);
}
