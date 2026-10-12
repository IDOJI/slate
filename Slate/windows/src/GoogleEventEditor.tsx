import {t as tr,localeTag} from './i18n';
import {useEffect,useRef,useState} from 'react';
import type {ExternalEdit,TimeTableExternalEvent} from './TimeTable.tsx';
import {minuteLabel,validTimeRange} from './timetable';

export function GoogleEventEditor({event,onSave,onDelete,onClose}:{event:TimeTableExternalEvent;onSave:(changes:ExternalEdit)=>Promise<void>;onDelete?:()=>Promise<void>;onClose:()=>void}){
 const [title,setTitle]=useState(event.title),[notes,setNotes]=useState(event.notes??''),[start,setStart]=useState(minuteLabel(event.startMinute)),[end,setEnd]=useState(minuteLabel(event.endMinute)),[operation,setOperation]=useState<'save'|'delete'|null>(null),[error,setError]=useState('');
 const busy=operation!==null;
 const [confirmDelete,setConfirmDelete]=useState(false);
 const form=useRef<HTMLFormElement>(null);
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;return()=>previous?.focus({preventScroll:true});},[]);
 const save=async()=>{if(busy)return;const changes:ExternalEdit={title:title.trim(),notes};if(!changes.title){setError(tr("일정 제목을 입력해 주세요."));return;}
  const parse=(text:string)=>text==='24:00'?1440:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)?Number(text.slice(0,2))*60+Number(text.slice(3)):NaN;
  if(event.timeEditable){changes.startMinute=parse(start);changes.endMinute=parse(end);if(!validTimeRange(changes.startMinute,changes.endMinute)){setError(tr("시간을 HH:MM 형식으로 입력하고 종료 시간을 시작 시간 뒤로 지정해 주세요."));return;}}
  setOperation('save');setError('');try{await onSave(changes);onClose();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setOperation(null);}
 };
 return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}><form ref={form} className="dialog compact google-event-editor" role="dialog" aria-modal="true" aria-label={tr("Google 일정 수정")} onSubmit={e=>{e.preventDefault();void save();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&!busy){e.preventDefault();onClose();}if(e.key==='Tab'){const fields=[...form.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)')],first=fields[0],last=fields.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}}>
  <div className="dialog-heading"><h2>{tr("Google 일정 수정")}</h2><button type="button" className="icon-button" disabled={busy} aria-label={tr("Google 일정 수정 닫기")} onClick={onClose}>×</button></div>
  {event.recurring&&<p className="hint">{tr("반복 일정 · 선택한 날짜의 일정만 변경합니다.")}</p>}
  <label>{tr("제목")}<input aria-label={tr("Google 일정 제목")} autoFocus maxLength={500} disabled={busy} value={title} onChange={e=>setTitle(e.target.value)}/></label>
  {event.timeEditable?<div className="google-event-times"><label>{tr("시작")}<input aria-label={tr("Google 일정 시작 시간")} inputMode="numeric" disabled={busy} value={start} onChange={e=>setStart(e.target.value)} placeholder="09:00"/></label><label>{tr("종료")}<input aria-label={tr("Google 일정 종료 시간")} inputMode="numeric" disabled={busy} value={end} onChange={e=>setEnd(e.target.value)} placeholder="09:30"/></label></div>:<p className="hint">{tr("종일 또는 날짜를 넘는 일정은 여기서 제목·내용을 수정할 수 있습니다.")}</p>}
  <label>{tr("내용")}<textarea aria-label={tr("Google 일정 내용")} maxLength={50000} disabled={busy} value={notes} onChange={e=>setNotes(e.target.value)} rows={5}/></label>
  {error&&<p className="inline-error" role="alert">{tr(error)}</p>}
  <p className="hint">{tr("저장하면 Google Calendar에도 반영됩니다.")}</p>
  {onDelete&&<div>{confirmDelete?<><p>이 일정을 Google Calendar에서도 삭제할까요?</p><button type="button" disabled={busy} onClick={()=>{if(busy)return;setOperation('delete');setError('');void onDelete().then(onClose).catch(cause=>setError(cause instanceof Error?cause.message:String(cause))).finally(()=>setOperation(null));}}>삭제 확인</button><button type="button" disabled={busy} onClick={()=>setConfirmDelete(false)}>취소</button></>:<button type="button" disabled={busy} onClick={()=>setConfirmDelete(true)}>Google 일정 삭제</button>}</div>}
  <button className="primary full" disabled={busy||!title.trim()}>{operation==='delete'?tr("Google에서 삭제 중…"):busy?tr("Google에 저장 중…"):tr("Google에 저장")}</button>
 </form></div>;
}
