import {useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent} from 'react';
import type {Snapshot, Task} from './types';
import {t} from './i18n';
import {resolvedProjectColor} from './projectLifecycle';
import {CARD_HEIGHT, CARD_WIDTH, mapLayout, readBoard, toggleEdge, type Board, type Point} from './taskMapModel';
import './task-map.css';

const storageKey = 'slate.taskMap.v1';
type Props = {
  data: Snapshot; tasks: Task[]; onOpen: (id: string) => void; onToggle: (task: Task) => void;
  onAdd: (categoryId: string) => void; busy: boolean; reveal: string | null;
};
type Drag = {id: string; pointer: number; offset: Point; origin: Point; moved: boolean};
function load() {
  try {return {board: readBoard(localStorage.getItem(storageKey)), failed: false};}
  catch {return {board: readBoard(null), failed: true};}
}
export function TaskMap({data,tasks,onOpen,onToggle,onAdd,busy,reveal}: Props) {
  const [initial] = useState(load);
  const [board, setBoard] = useState(initial.board);
  const [scope, setScope] = useState('');
  const [completed, setCompleted] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState(1);
  const [preview, setPreview] = useState<{id: string; at: Point} | null>(null);
  const viewport = useRef<HTMLDivElement>(null), plane = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const categories = new Map(data.categories.filter(c => !c.deletedAt).map(c => [c.id,c]));
  const sections = new Map(data.sections.filter(s => !s.deletedAt).map(s => [s.id,s.name]));
  const project = categories.has(scope) ? scope : '';
  const shown = useMemo(() => tasks.filter(task => (!project || task.categoryId === project) && (completed || !task.completedAt)), [tasks,project,completed]);
  const {points,hubs} = useMemo(() => mapLayout(shown,board.pins,3), [shown, board.pins]);
  const activeSource = source && points.has(source) ? source : null;
  const point = (id: string) => preview?.id === id ? preview.at : points.get(id)!;
  let width = 300, height = 220;
  for (const id of points.keys()) {const {x,y} = point(id); width=Math.max(width,x+CARD_WIDTH+60); height=Math.max(height,y+CARD_HEIGHT+60);}
  for (const {at} of hubs) {width=Math.max(width,at.x+CARD_WIDTH+40); height=Math.max(height,at.y+60);}
  const edges = board.edges.filter(([a,b]) => points.has(a) && points.has(b));
  const lastReveal = useRef<string|null>(null);
  useEffect(() => {
    if (!reveal || reveal === lastReveal.current) return;
    const added=tasks.find(task=>task.id===reveal);
    if (added && project && added.categoryId!==project) {setScope(added.categoryId); return;}
    lastReveal.current=reveal;
    const card = plane.current?.querySelector<HTMLElement>('[data-map-task="'+CSS.escape(reveal)+'"]');
    card?.scrollIntoView({block:'nearest',inline:'nearest'});
  }, [reveal, project, tasks]);
  function save(next: Board) {
    if (initial.failed) return false;
    try {localStorage.setItem(storageKey,JSON.stringify(next)); setBoard(next); setMessage(''); return true;}
    catch {setMessage(t('관계도를 저장하지 못했습니다. 다시 시도해 주세요.')); return false;}
  }
  function connect(id: string) {
    if (!activeSource) {setSource(id); setMessage(''); return;}
    if (activeSource === id) {setSource(null); setMessage(''); return;}
    const updated = toggleEdge(board.edges,activeSource,id);
    if (!updated) {setMessage(t('순환 관계가 생깁니다. 다른 후속 할 일을 선택하세요.')); return;}
    if (save({...board,edges:updated})) setSource(null);
  }
  function world(event: PointerEvent) {
    const rect = plane.current!.getBoundingClientRect();
    return {x:(event.clientX-rect.left)/zoom,y:(event.clientY-rect.top)/zoom};
  }
  function start(event: PointerEvent<HTMLElement>, id: string) {
    if (initial.failed || drag.current || event.button !== 0 || !event.isPrimary || (event.target as Element).closest('button[data-control]')) return;
    const cursor = world(event), p = point(id);
    drag.current = {id,pointer:event.pointerId,origin:{x:event.clientX,y:event.clientY},offset:{x:cursor.x-p.x,y:cursor.y-p.y},moved:false};
    // Capture on the original target to preserve its click when the pointer stays still.
    (event.target as Element).setPointerCapture(event.pointerId);
  }
  function movedPoint(event: PointerEvent, current: Drag) {
    const p = world(event);
    return {x:Math.max(0, Math.round(p.x-current.offset.x)),y:Math.max(0, Math.round(p.y-current.offset.y))};
  }
  function move(event: PointerEvent) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (!current.moved && Math.hypot(event.clientX-current.origin.x,event.clientY-current.origin.y)<5) return;
    current.moved=true;
    const v=viewport.current!, rect=v.getBoundingClientRect();
    if (event.clientX>rect.right-28) v.scrollLeft+=14;
    if (event.clientY>rect.bottom-28) v.scrollTop+=14;
    if (event.clientX<rect.left+28) v.scrollLeft-=14;
    if (event.clientY<rect.top+28) v.scrollTop-=14;
    setPreview({id:current.id,at:movedPoint(event,current)});
  }
  const suppressClick = useRef(false);
  function stop() {drag.current=null; setPreview(null);}
  function finish(event: PointerEvent) {
    const current=drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (current.moved) {
      save({...board,pins:{...board.pins,[current.id]:movedPoint(event,current)}});
      suppressClick.current=true;
      window.setTimeout(()=>{suppressClick.current=false;},0);
    }
    stop();
  }
  const sourceTitle = shown.find(task => task.id === activeSource)?.title;
  const matches = search.trim() ? shown.filter(task=>task.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).slice(0,8) : [];
  const byId = new Map(tasks.map(task=>[task.id,task]));
  const predecessors = new Map<string,Task[]>();
  for (const [from,to] of board.edges) {
    const task = byId.get(from);
    if (!task) continue;
    if (!predecessors.has(to)) predecessors.set(to,[]);
    predecessors.get(to)!.push(task);
  }
  function locate(id: string) {
    const button = plane.current?.querySelector<HTMLButtonElement>('[data-map-task="'+CSS.escape(id)+'"] .map-title');
    button?.scrollIntoView({block:'center',inline:'center'});
    button?.focus({preventScroll:true}); setSearch('');
  }
  return <section className="task-map" aria-label={t('할 일 관계도')} onKeyDown={e=>{
    if(e.key==='Escape' && activeSource){e.stopPropagation();setSource(null);setMessage('');}
  }}>
    <div className="map-tools">
      <select aria-label={t('프로젝트')} value={project} onChange={e=>{setScope(e.target.value);setSource(null); viewport.current?.scrollTo(0,0);}}>
        <option value="">{t('전체 프로젝트')}</option>{[...categories.values()].map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <div className="map-find"><input type="search" value={search} aria-label={t('관계도에서 찾기')} placeholder={t('관계도에서 찾기')} onChange={e=>setSearch(e.target.value)}
        onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(e.key==='Enter'&&matches[0]){e.preventDefault();locate(matches[0].id);}if(e.key==='Escape'){e.stopPropagation();setSearch('');}}}/>
        {search.trim() && <div className="map-results">{matches.length ? matches.map(task=><button key={task.id} onClick={()=>locate(task.id)}>{task.title}</button>) : t('검색 결과가 없습니다.')}</div>}
      </div>
      <label><input type="checkbox" checked={completed} onChange={e=>setCompleted(e.target.checked)}/>{t('완료 포함')}</label>
      <button className="primary" disabled={busy} onClick={()=>onAdd(project || 'inbox')}>{t('새 할 일')}</button>
      <div className="map-zoom">
        <button aria-label={t('축소')} disabled={zoom<=0.5} onClick={()=>setZoom(z=>z-0.25)}>−</button>
        <output>{Math.round(zoom*100)}%</output>
        <button aria-label={t('확대')} disabled={zoom>=1.5} onClick={()=>setZoom(z=>z+0.25)}>＋</button>
      </div>
    </div>
    <div className="map-caption" role="status">{initial.failed ? t('저장된 관계도를 읽을 수 없습니다.') : message || (activeSource ?
      t('「{0}」의 후속 할 일을 선택하세요.',sourceTitle) : t('카드를 끌어 배치하고 ↗로 후속 할 일을 연결하세요.'))}
      {activeSource && <button onClick={()=>{setSource(null);setMessage('');}}>{t('취소')}</button>}</div>
    <div ref={viewport} className="map-viewport">
      {!shown.length ? <p className="map-empty">{t('표시할 할 일이 없습니다.')}</p> :
      <div style={{width:width*zoom,height:height*zoom,overflow:'hidden'}}>
        <div ref={plane} className="map-plane" style={{width,height,transform:'scale('+zoom+')'}} onPointerMove={move} onPointerUp={finish} onPointerCancel={stop} onLostPointerCapture={stop}
          onClickCapture={e=>{if(suppressClick.current){e.preventDefault();e.stopPropagation();}}}>
          <svg className="map-wires" width={width} height={height} aria-hidden="true">
            <defs><marker id="map-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8Z" fill="var(--accent)"/></marker></defs>
            {hubs.map(({key,at,members})=><g key={key} className="map-branches">{members.map(task=>{
              const p=point(task.id), trunk=at.x+7, y=p.y+CARD_HEIGHT/2;
              return <path key={task.id} d={`M ${trunk} ${at.y+30} V ${y} H ${p.x}`}/>;
            })}</g>)}
            {edges.map(([a,b])=>{
              const p=point(a), q=point(b);
              const dx=q.x-p.x, dy=q.y-p.y;
              // Route a long vertical dependency outside the intervening cards.
              if (Math.abs(dx)<CARD_WIDTH/2 && Math.abs(dy)>2*CARD_HEIGHT) {
                const start=p.x+CARD_WIDTH, end=q.x+CARD_WIDTH;
                const rail=Math.max(start,end)+26, sy=p.y+CARD_HEIGHT/2, ey=q.y+CARD_HEIGHT/2;
                return <path className="map-edge" key={JSON.stringify([a,b])} d={`M ${start} ${sy} H ${rail} V ${ey} H ${end}`} markerEnd="url(#map-arrow)"/>;
              }
              const vertical=Math.abs(dx)<CARD_WIDTH && Math.abs(dy)>=CARD_HEIGHT;
              const dir=Math.sign(vertical?dy:dx)||1;
              const vx=vertical?0:dir, vy=vertical?dir:0;
              const sx=p.x+(1+vx)*CARD_WIDTH/2, sy=p.y+(1+vy)*CARD_HEIGHT/2;
              const ex=q.x+(1-vx)*CARD_WIDTH/2, ey=q.y+(1-vy)*CARD_HEIGHT/2;
              const bend=Math.max(12,Math.min(100,Math.abs(vertical?ey-sy:ex-sx)*0.45));
              return <path className="map-edge" key={JSON.stringify([a,b])} d={`M ${sx} ${sy} C ${sx+vx*bend} ${sy+vy*bend}, ${ex-vx*bend} ${ey-vy*bend}, ${ex} ${ey}`} markerEnd="url(#map-arrow)"/>;
            })}
          </svg>
          {hubs.map(({key,at,members})=>{
            const first=members[0], c=categories.get(first.categoryId)!;
            return <div key={key} className="map-hub" style={{left:at.x,top:at.y,'--map-color':resolvedProjectColor(c).hex} as CSSProperties} title={[c.name,sections.get(first.sectionId??'')].filter(Boolean).join(' › ')}>
              <i/><strong>{c.name}{first.sectionId && ' › '+sections.get(first.sectionId)}</strong><small>{members.length}</small></div>;
          })}
          {shown.map(task=>{
            const p=point(task.id), existing=activeSource && board.edges.some(([a,b])=>a===activeSource && b===task.id);
            const before=predecessors.get(task.id)??[], pending=before.filter(item=>!item.completedAt);
            const linkLabel=activeSource===task.id?t('취소'):existing?t('연결 해제'):activeSource?t('후속 할 일로 연결'):t('후속 할 일 연결');
            return <article key={task.id} data-map-task={task.id} className="map-card" data-source={activeSource===task.id || undefined} data-dragging={preview?.id===task.id || undefined}
              style={{left:p.x,top:p.y,width:CARD_WIDTH,height:CARD_HEIGHT,'--map-color':resolvedProjectColor(categories.get(task.categoryId)!).hex} as CSSProperties} onPointerDown={e=>start(e,task.id)}>
              <button className="map-title" title={task.title} onClick={()=>activeSource?connect(task.id):onOpen(task.id)} onKeyDown={e=>{
                if (!e.altKey || !['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) return;
                e.preventDefault();e.stopPropagation();
                save({...board,pins:{...board.pins,[task.id]:{x:Math.max(0,p.x+(e.key==='ArrowRight'?16:e.key==='ArrowLeft'?-16:0)),y:Math.max(0,p.y+(e.key==='ArrowDown'?16:e.key==='ArrowUp'?-16:0))}}});
              }}>{task.title}</button>
              <div className="map-card-foot"><button data-control="" className="map-check" aria-pressed={!!task.completedAt} aria-label={t('완료 / 해제')+' · '+task.title} disabled={busy} onClick={()=>onToggle(task)}>{task.completedAt?'☑':'☐'}</button>
                <small title={before.map(item=>item.title).join(' · ')}>{before.length ? pending.length?t('선행 {0}개 남음',pending.length):t('선행 완료') : task.deadlineDate??''}</small>
                <button data-control="" className="map-port" disabled={initial.failed} title={linkLabel} aria-label={linkLabel+' · '+task.title} onClick={()=>connect(task.id)}>{existing?'−':activeSource===task.id?'×':'↗'}</button></div>
            </article>;
          })}
        </div>
      </div>}
    </div>
  </section>;
}
