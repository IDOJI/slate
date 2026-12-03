import {useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {selectRange} from './taskSelection';
import {t as tr} from './i18n';
import type {Subtask} from './subtasks';
import type {ChecklistDestination} from './checklistTransfer';
import {V2Dialog} from './V2Dialog';

type Props = {
  items: Subtask[];
  disabled: boolean;
  destinations: ChecklistDestination[];
  onPlace: (ids: string[], boundary: number) => void;
  onTransfer?: (ids: string[], target: string) => Promise<void>;
  onToggleGroup: (ids: string[]) => void;
  navigate: (event: KeyboardEvent, index: number) => void;
  children: (item: Subtask, index: number) => ReactNode;
  composer: ReactNode;
};

export function ChecklistRows({items, disabled, destinations, onPlace, onTransfer, onToggleGroup, navigate, children, composer}: Props) {
  const list = useRef<HTMLUListElement>(null);
  const [mode, setMode] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [dragging, setDragging] = useState<string[]>([]);
  const [edge, setEdge] = useState<number|null>(null);
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const anchor = useRef<string|null>(null);
  const positions = useRef(new Map<string,number>());
  const ids = items.map(item => item.id);
  const selected = ids.filter(id => selection.includes(id));
  const start = ids.indexOf(selected[0]), end = ids.indexOf(selected[selected.length - 1]);
  const selecting = !disabled && (mode || selected.length > 0);

  function reset() {
    setSelection([]); setMode(false); setError(''); anchor.current = null;
  }
  function choose(id: string, range: boolean, additive: boolean) {
    if (range) {
      const span = selectRange(ids, anchor.current, id);
      setSelection(additive ? [...new Set([...selected,...span])] : span);
    } else {
      setSelection(selected.includes(id) ? selected.filter(value => value !== id) : [...selected,id]);
      anchor.current = id;
    }
    setMode(true); setError('');
  }
  function focusGrip(id: string) {
    list.current?.querySelector<HTMLButtonElement>(`[data-subtask-id="${CSS.escape(id)}"] .checklist-grip`)?.focus();
  }
  function place(group: string[], boundary: number) {
    positions.current.clear();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      list.current?.querySelectorAll<HTMLElement>('[data-subtask-id]').forEach(row => positions.current.set(row.dataset.subtaskId!, row.getBoundingClientRect().top));
    }
    onPlace(group, boundary);
  }
  useLayoutEffect(() => {
    if (!positions.current.size) return;
    list.current?.querySelectorAll<HTMLElement>('[data-subtask-id]').forEach(row => {
      const old = positions.current.get(row.dataset.subtaskId!);
      const distance = old === undefined ? 0 : old - row.getBoundingClientRect().top;
      if (distance) row.animate([{transform:`translateY(${distance}px)`},{transform:'none'}],{duration:150,easing:'ease-out'});
    });
    positions.current.clear();
  }, [items]);

  function openPicker() {setQuery(''); setError(''); setPicker(true);}

  function selectionShortcut(event: KeyboardEvent) {
    if (!selecting || busy || !selected.length || event.altKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (!(event.metaKey || event.ctrlKey)) return;
    if (event.shiftKey && event.key.toLowerCase() === 'm') {
      event.preventDefault(); event.stopPropagation();
      if (onTransfer && !event.repeat) openPicker();
    } else if (!event.shiftKey && event.key.toLowerCase() === 'k') {
      event.preventDefault(); event.stopPropagation();
      if (!event.repeat) onToggleGroup(selected);
    }
  }

  function keys(event: KeyboardEvent, index: number) {
    if (disabled || busy || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.altKey) return;
    const key = event.key, mod = event.metaKey || event.ctrlKey;
    const grip = (event.target as HTMLElement).closest('.checklist-grip');
    if (selecting || grip) {
      if (key === 'Escape') reset();
      else if (mod && key.toLowerCase() === 'a') {setSelection(ids); setMode(true);}
      else if (!mod && event.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
        const next = ids[Math.max(0, Math.min(ids.length - 1, index + (key === 'ArrowUp' ? -1 : 1)))];
        anchor.current ??= ids[index]; choose(next, true, false); focusGrip(next);
      } else if (mod && selected.length && (key === 'ArrowUp' || key === 'ArrowDown')) {
        if (!event.repeat && (key === 'ArrowUp' ? start > 0 : end < ids.length - 1)) place(selected,key === 'ArrowUp' ? start - 1 : end + 2);
      } else if (!mod && !event.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown') && grip) {
        const next=ids[Math.max(0,Math.min(ids.length-1,index+(key === 'ArrowUp' ? -1 : 1)))];
        anchor.current=next; setSelection([next]); setMode(true); focusGrip(next);
      } else if (grip && (key === 'Enter' || key === ' ')) return; // native button activation
      else {navigate(event,index); return;}
      event.preventDefault(); event.stopPropagation(); return;
    }
    navigate(event,index);
  }

  function startDrag(event: DragEvent, id: string) {
    if (disabled || busy) {event.preventDefault(); return;}
    if (!selecting && !(event.target as Element).closest('.checklist-grip')) return;
    const group = selected.includes(id) ? selected : [id];
    setSelection(group); setMode(true); setDragging(group); setError('');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-slate-checklist','move');
    const row = event.currentTarget.closest('li');
    if (row) event.dataTransfer.setDragImage(row,16,14);
    event.stopPropagation();
  }
  function finishDrag() {setDragging([]); setEdge(null);}
  function boundaryAt(event: DragEvent) {
    const row = (event.target as HTMLElement).closest<HTMLElement>('[data-subtask-id]');
    if (!row) return items.length;
    const rect = row.getBoundingClientRect();
    return ids.indexOf(row.dataset.subtaskId!) + Number(event.clientY >= rect.top + rect.height / 2);
  }
  async function transfer(group: string[], target: string) {
    if (!onTransfer || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');
    try {await onTransfer(group,target); setPicker(false); reset();}
    catch (cause) {setError(cause instanceof Error ? cause.message : String(cause));}
    finally {inFlight.current = false; setBusy(false);}
  }

  // Only a drag started in this mounted editor can be dropped on another task.
  useEffect(() => {
    if (!dragging.length || !onTransfer) return;
    const targets = new Set(destinations.map(item => item.id));
    let marked: HTMLElement|null = null;
    function mark(row: HTMLElement|null) {
      if (marked === row) return;
      marked?.classList.remove('checklist-drop-target');
      marked = row; marked?.classList.add('checklist-drop-target');
    }
    function target(event: globalThis.DragEvent) {
      const row = (event.target as Element)?.closest<HTMLElement>('.task-row[data-task-id]');
      return row && targets.has(row.dataset.taskId!) ? row : null;
    }
    function over(event: globalThis.DragEvent) {
      const row = target(event); mark(row);
      if (row) {event.preventDefault(); event.stopPropagation(); if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';}
    }
    function drop(event: globalThis.DragEvent) {
      const row = target(event);
      if (!row) return;
      event.preventDefault(); event.stopPropagation(); mark(null);
      finishDrag(); void transfer(dragging,row.dataset.taskId!);
    }
    document.addEventListener('dragover',over,true); document.addEventListener('drop',drop,true);
    return () => {mark(null); document.removeEventListener('dragover',over,true); document.removeEventListener('drop',drop,true);};
  }, [dragging, destinations, onTransfer]);

  const matches = picker ? destinations.filter(item => (item.title+' '+item.location).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : [];
  return <>
    <div className="checklist-heading" onKeyDownCapture={selectionShortcut}>
      {selecting ? <div className="checklist-tools">
        <span aria-live="polite">{tr('{0}개 선택',selected.length)}</span>
        <button type="button" aria-label={tr('선택 항목 위로 이동')} disabled={busy || start <= 0} onClick={() => place(selected,start-1)}>↑</button>
        <button type="button" aria-label={tr('선택 항목 아래로 이동')} disabled={busy || end < 0 || end >= items.length-1} onClick={() => place(selected,end+2)}>↓</button>
        {onTransfer && <button type="button" disabled={busy || !selected.length} onClick={openPicker}>{tr('다른 할 일로…')}</button>}
      </div> : <h3>{tr('하위 할 일')}</h3>}
      {!disabled && items.length > 0 && <button type="button" aria-pressed={selecting} disabled={busy} onClick={() => selecting ? reset() : setMode(true)}>{selecting ? tr('선택 해제') : tr('선택')}</button>}
    </div>
    <ul ref={list} onKeyDownCapture={selectionShortcut} data-selecting={selecting || undefined} onDragEnd={finishDrag}
      onDragOver={event => {if (dragging.length) {event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect='move'; setEdge(boundaryAt(event));}}}
      onDragLeave={event => {if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setEdge(null);}}
      onDrop={event => {if (dragging.length) {event.preventDefault(); event.stopPropagation(); place(dragging,boundaryAt(event)); finishDrag();}}}>
      {items.map((item,index) => <li key={item.id} data-subtask-id={item.id} className={item.completed?'subtask-completed':''}
        data-picked={selected.includes(item.id) || undefined} data-edge={edge === index ? 'before' : edge === items.length && index === items.length-1 ? 'after' : undefined}
        draggable={selecting && !busy} onDragStart={event => startDrag(event,item.id)} onKeyDown={event => keys(event,index)}
        onMouseDownCapture={event => {
          if (disabled || busy || event.button !== 0) return;
          const control=(event.target as HTMLElement).closest('button,input,a');
          if (control) return;
          if (selecting || event.shiftKey || event.metaKey || event.ctrlKey) event.preventDefault();
          else anchor.current=item.id;
        }}
        onClickCapture={event => {
          if (disabled || busy || (event.target as HTMLElement).closest('button,input,a')) return;
          if (selecting || event.shiftKey || event.metaKey || event.ctrlKey) {
            event.preventDefault(); event.stopPropagation(); choose(item.id,event.shiftKey,event.metaKey||event.ctrlKey); focusGrip(item.id);
          }
        }}>
        {!disabled && <button type="button" className="checklist-grip" draggable={!busy} disabled={busy}
          aria-label={tr('하위 할 일 {0} 선택',index+1)} aria-pressed={selected.includes(item.id)} title={tr('선택 또는 드래그')}
          onClick={event => choose(item.id,event.shiftKey,event.metaKey||event.ctrlKey)}><i aria-hidden="true"/></button>}
        {children(item,index)}
      </li>)}
      {composer}
    </ul>
    {error && !picker && <p className="subtask-entry-error" role="alert">{tr(error)}</p>}
    {picker && createPortal(<V2Dialog title={tr('다른 할 일로 이동')} busy={busy} onClose={() => {setPicker(false); setError('');}} className="checklist-picker">
      <input type="search" aria-label={tr('할 일 검색')} placeholder={tr('할 일 검색')} value={query} disabled={busy} onChange={event => setQuery(event.target.value)}/>
      <div className="checklist-destinations">{matches.map(item => <button type="button" key={item.id} disabled={busy} onClick={() => void transfer(selected,item.id)}>
        <span>{item.title}</span><small>{item.location}</small>
      </button>)}</div>
      {!matches.length && <p role="status">{tr('일치하는 결과가 없습니다.')}</p>}
      {error && <p className="inline-error" role="alert">{tr(error)}</p>}
    </V2Dialog>,document.body)}
  </>;
}
