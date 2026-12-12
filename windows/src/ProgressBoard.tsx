import {useId, useState, type CSSProperties, type ReactNode} from 'react';
import type {CategoryOrderMode} from './categoryOrder';
import {dayDifference} from './domain';
import {localeTag, t} from './i18n';
import {resolvedProjectColor} from './projectLifecycle';
import {progressGroups, progressKey, readChoices, readLinks, type Choices, type Focus, type WorkGroup} from './progressModel';
import {minuteLabel, validTimeRange} from './timetable';
import type {Snapshot, Task} from './types';
import './progress-board.css';

type Props = {
  data: Snapshot;
  today: string;
  order: CategoryOrderMode;
  busy: boolean;
  composer: ReactNode;
  onOpen: (id: string) => void;
  onToggle: (task: Task) => void;
  onAdd: (project: string, section: string | null) => void;
  onProject: (id: string) => void;
  onDeadlines: () => void;
};

function loadChoices() {
  try { return {choices: readChoices(localStorage.getItem(progressKey)), error: false}; }
  catch { return {choices: {} as Choices, error: true}; }
}

function Pin({active}: {active: boolean}) {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 3 6 6-2 1-4.5 4.5.5 3.5-2 1-8-8 1-2 3.5.5L14 5zM9 15l-6 6"/>
  </svg>;
}

function WorkCard({group, blockers, today, busy, onChange, onToggle, onOpen, onProject, onAdd}: {
  group: WorkGroup; blockers: Map<string, Task[]>; onChange: (change: Partial<Focus>) => void;
} & Pick<Props, 'today'|'busy'|'onToggle'|'onOpen'|'onProject'|'onAdd'>) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const {project, section, tasks, completed, nearest, pinned} = group;
  const name = section?.name ?? project.name;
  const current = tasks[0], total = completed + tasks.length;
  const pending = blockers.get(current.id);
  const due = nearest?.deadlineDate;
  const days = due ? dayDifference(due, today) : null;
  const pin = pinned ? t('고정 해제') : t('상단에 고정');
  const date = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString(localeTag(), {
    year: value.slice(0,4) !== today.slice(0,4) ? 'numeric' : undefined, month: 'short', day: 'numeric',
  });
  const scheduled = current.scheduledDate;
  const timed = validTimeRange(current.scheduledStartMinute, current.scheduledEndMinute);
  const style = {'--project': resolvedProjectColor(project).hex} as CSSProperties;
  return <article className="work-card" data-pinned={pinned} data-work-group={group.key} style={style}>
    <div className="work-identity">
      <button className="work-project" disabled={busy} title={project.name} onClick={() => onProject(project.id)}>
        <i aria-hidden="true"/><span>{section ? project.name : t('그룹 없음')}</span>
      </button>
      <button className="work-icon work-pin" aria-label={pin + ' · ' + name} title={pin} aria-pressed={pinned}
        onClick={() => onChange({pinned: !pinned})}><Pin active={pinned}/></button>
    </div>
    <div className="work-heading">
      <h2 title={name}>{name}</h2>
      {nearest && due && days !== null && <button className="work-due" data-soon={days <= 1} disabled={busy}
        title={t('가장 가까운 마감 · {0} · {1}', nearest.title, due)}
        aria-label={t('가장 가까운 마감 · {0} · {1}', nearest.title, due)} onClick={() => onOpen(nearest.id)}>
        <time dateTime={due}>{days < 0 ? t('{0}일 지남', -days) : days === 0 ? t('오늘 마감') :
          days === 1 ? t('내일 마감') : t('{0} 마감', date(due))}</time>
      </button>}
    </div>
    <div className="work-progress">
      <div role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}>
        <div style={{width: (completed * 100 / total) + '%'}}/>
      </div>
      <span>{t('{0}/{1} 완료', completed, total)}</span>
    </div>
    <div className="work-current" data-work-current={current.id}>
      <button className="work-check" disabled={busy} aria-label={t('{0} 완료', current.title)} onClick={() => onToggle(current)}>
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
      </button>
      <button className="work-title" disabled={busy} title={current.title} onClick={() => onOpen(current.id)}>
        <span>{current.title}</span>
        {scheduled && <small>{scheduled === today ? t('오늘') : t('{0} 예정', date(scheduled))}
          {timed && ' · ' + minuteLabel(current.scheduledStartMinute!) + '–' + minuteLabel(current.scheduledEndMinute!)}</small>}
      </button>
    </div>
    {pending && <button className="work-blocker" disabled={busy} title={pending.map(task => task.title).join(' · ')}
      onClick={() => onOpen(pending[0].id)}>{t('먼저 할 일 · {0}', pending[0].title)}</button>}
    <div className="work-actions">
      {tasks.length > 1 ? <button className="work-expand" aria-expanded={expanded} aria-controls={listId}
        onClick={() => setExpanded(!expanded)}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
        {expanded ? t('접기') : t('다른 할 일 {0}개', tasks.length - 1)}
      </button> : <span>{t('마지막 할 일')}</span>}
      <button className="work-icon work-add" disabled={busy} aria-label={t('할 일 추가') + ' · ' + name}
        title={t('할 일 추가')} onClick={() => onAdd(project.id, section?.id ?? null)}>＋</button>
    </div>
    <div id={listId} className="work-queue" hidden={!expanded || tasks.length === 1}>
      {expanded && tasks.slice(1).map(task => <div className="work-option" key={task.id}>
        <button disabled={busy} title={task.title} onClick={() => onOpen(task.id)}>{task.title}
          {task.deadlineDate && <small>{t('{0} 마감', date(task.deadlineDate))}</small>}
        </button>
        <button disabled={busy} aria-label={t('지금 하기') + ' · ' + task.title}
          onClick={() => {onChange({current: task.id, pinned: true}); setExpanded(false);}}>{t('지금 하기')}</button>
      </div>)}
    </div>
  </article>;
}

export function ProgressBoard(props: Props) {
  const {data, today, order, busy, composer, onDeadlines, onAdd} = props;
  const [edges] = useState(() => {
    try { return readLinks(localStorage.getItem('slate.taskMap.v1')); }
    catch { return []; }
  });
  const [initial] = useState(loadChoices);
  const [choices, setChoices] = useState(initial.choices);
  const [error, setError] = useState(initial.error);
  const {rows, blockers, remaining} = progressGroups(data, today, order, choices, edges);
  const [filter, setFilter] = useState<'all' | 'pinned' | 'due'>(() => {
    try { return localStorage.getItem('slate.progress.pinnedOnly') === 'true' && rows.some(row => row.pinned) ? 'pinned' : 'all'; }
    catch { return 'all'; }
  });
  function choose(next: typeof filter) {
    setFilter(next);
    try { localStorage.setItem('slate.progress.pinnedOnly', String(next === 'pinned')); }
    catch { setError(true); }
  }
  const [search, setSearch] = useState('');
  const due = (group: WorkGroup) => !!group.nearest && dayDifference(group.nearest.deadlineDate!, today) <= 7;
  const needle = search.trim().toLocaleLowerCase();
  const visible = rows.filter(group => (filter === 'all' || (filter === 'pinned' ? group.pinned : due(group))) &&
    (!needle || [group.project.name, group.section?.name].some(name => name?.toLocaleLowerCase().includes(needle))));
  function change(group: WorkGroup, patch: Partial<Focus>) {
    const choice = {...(choices[group.key] ?? {pinned: false, current: null}), ...patch};
    const next = {...choices, [group.key]: choice};
    if (!choice.pinned && !choice.current) delete next[group.key];
    setChoices(next);
    if (!initial.error) {
      try { localStorage.setItem(progressKey, JSON.stringify(next)); setError(false); }
      catch { setError(true); }
    }
  }
  const tabs = [['all', t('전체'), rows.length], ['pinned', t('고정한 그룹'), rows.filter(row => row.pinned).length],
    ['due', t('7일 이내 마감'), rows.filter(due).length]] as const;
  return <section className="progress-board" aria-label={t('진행 현황')}>
    <div className="work-header">
      <div><h1>{t('진행 현황')}</h1>
        <p>{t('프로젝트 {0}개 · 남은 할 일 {1}개', new Set(rows.filter(g => g.project.id !== 'inbox').map(g => g.project.id)).size, remaining)}</p>
      </div>
      <div className="work-tools">
        <button className="secondary" disabled={busy} onClick={onDeadlines}>{t('마감일 비교')}</button>
        <button className="primary" disabled={busy} onClick={() => onAdd('inbox', null)}>＋ {t('새 할 일')}</button>
      </div>
    </div>
    {composer}
    <div className="work-filters">
      <div role="group" aria-label={t('그룹 필터')}>
        {tabs.map(([id, label, count]) => <button key={id} aria-pressed={filter === id} onClick={() => choose(id)}>
          {label}<span>{count}</span>
        </button>)}
      </div>
      <label>
        <svg height="16" width="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="m12 12 5 5"/></svg>
        <input type="search" value={search} aria-label={t('프로젝트 또는 그룹 찾기')} placeholder={t('프로젝트 또는 그룹 찾기')}
          onChange={event => setSearch(event.target.value)} onKeyDown={event => {if (event.key === 'Escape') {setSearch(''); event.stopPropagation();}}}/>
      </label>
    </div>
    {error && <p role="alert">{t('고정과 선택은 이번 실행에서만 유지됩니다.')}</p>}
    {!visible.length && <div className="work-empty">
      <h2>{!rows.length ? t('남은 할 일이 없어요') : filter === 'pinned' && !needle ?
        t('자주 보는 그룹의 핀을 눌러 여기에 모아 보세요.') : t('조건에 맞는 그룹이 없어요')}</h2>
      {(filter !== 'all' || needle) && <button className="secondary" onClick={() => {setSearch(''); choose('all');}}>{t('전체 보기')}</button>}
    </div>}
    <div className="work-grid">
      {visible.map(group => <WorkCard key={group.key} group={group} blockers={blockers} today={today} busy={busy}
        onChange={patch => change(group, patch)} onToggle={props.onToggle} onOpen={props.onOpen}
        onProject={props.onProject} onAdd={onAdd}/>)}
    </div>
  </section>;
}
