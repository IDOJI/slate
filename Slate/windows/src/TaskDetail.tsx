import {categoryFamilyStyle} from './categoryFamilies';
import {useEffect,useRef,useState,type ComponentType} from 'react';
import {active,dDay} from './domain';
import {t as tr,localeTag} from './i18n';
import {TaskNotesEditor} from './TaskNotesEditor';
import {TaskTags} from './TaskTags';
import {taskTags} from './taskTagModel';
import {detailMinute,detailTimePatch} from './taskDetailModel';
import {ddayTogglePatch} from './ddayActions';
import {localDetailLight,syncDetailLight} from './detailStatus';
import type {Attachment} from './attachments';
import type {Snapshot,Task} from './types';

type Props={Icon:ComponentType<{name:string;size?:number}>;ddayOnly:boolean;onRemoveDday:()=>void;archived:boolean;task:Task;data:Snapshot;today:string;attachments:Attachment[];onAttachment:(file:File,data:string)=>void;onDeleteAttachment:(id:string)=>void;onClose:()=>void;onPatch:(patch:Partial<Task>)=>Promise<void>;onToggle:()=>void;onTrash:()=>void;onRestore:()=>void;remoteState?:{authenticated:boolean;busy:boolean;pendingCount:number;lastError:string|null}|null};
export function TaskDetail({Icon,ddayOnly,onRemoveDday,archived,task,data,today,attachments,onAttachment,onDeleteAttachment,onClose,onPatch,onToggle,onTrash,onRestore,remoteState}:Props){
 const categories=active(data.categories).sort((a,b)=>a.name.localeCompare(b.name,'ko',{sensitivity:'base'})||a.id.localeCompare(b.id,'en'));
 const [title,setTitle]=useState(task.title),[pending,setPending]=useState(0),[saveError,setSaveError]=useState('');
 const [start,setStart]=useState(detailMinute(task.scheduledStartMinute)),[end,setEnd]=useState(detailMinute(task.scheduledEndMinute)),[timeError,setTimeError]=useState('');
 const titleRef=useRef<HTMLTextAreaElement>(null),editing=useRef(false),sequence=useRef(0),latest=useRef(new Map<string,number>()),failed=useRef<Partial<Task>>({}),requests=useRef(new Set<Promise<void>>());
 useEffect(()=>{if(!editing.current)setTitle(task.title);},[task.title]);
 useEffect(()=>{const input=titleRef.current;if(input){input.style.height='0px';input.style.height=Math.min(160,Math.max(36,input.scrollHeight))+'px';}},[title]);
 useEffect(()=>{setStart(detailMinute(task.scheduledStartMinute));setEnd(detailMinute(task.scheduledEndMinute));setTimeError('');},[task.scheduledStartMinute,task.scheduledEndMinute,task.scheduledDate]);
 function patch(value:Partial<Task>):Promise<void>{
  const id=++sequence.current;for(const key of Object.keys(value)){latest.current.set(key,id);delete (failed.current as Record<string,unknown>)[key];}setPending(n=>n+1);setSaveError('');
  const work=Promise.resolve().then(()=>onPatch(value)).catch(error=>{for(const key of Object.keys(value))if(latest.current.get(key)===id)(failed.current as Record<string,unknown>)[key]=(value as Record<string,unknown>)[key];if(Object.keys(failed.current).length)setSaveError(error instanceof Error?error.message:String(error));throw error;}).finally(()=>{requests.current.delete(work);setPending(n=>n-1);setSaveError(Object.keys(failed.current).length?tr('일부 변경이 저장되지 않았습니다.'):'');});requests.current.add(work);return work;
 }
 const request=(value:Partial<Task>)=>{void patch(value).catch(()=>{});};
 const commitTime=()=>{const result=detailTimePatch(task,start,end);setTimeError(result.error);if(result.patch)request(result.patch);};
 const close=async()=>{await Promise.allSettled([...requests.current]);if(Object.keys(failed.current).length){try{await patch({...failed.current});}catch{return;}}onClose();};
 const commitTitle=()=>{editing.current=false;const value=title.trim();if(!value)setTitle(task.title);else if(value!==task.title)request({title:value});};
 const localState=localDetailLight(pending,saveError,archived),remoteStateLight=syncDetailLight(remoteState);
 const localLabel=tr('로컬 저장')+' · '+tr(archived?'휴지통에 보관됨':saveError?'저장 실패':pending?'저장 중…':'로컬 저장됨');
 const remoteLabel=tr('온라인 동기화')+' · '+tr(remoteStateLight==='error'?'동기화 확인 필요':remoteStateLight==='pending'?'동기화 대기 중':remoteStateLight==='ready'?'동기화 연결됨':'동기화 연결 안 됨');
 return <aside className="detail-panel detail-polished" aria-label={tr(ddayOnly?'D-Day 자세히':'할 일 자세히')}>
  <div className="detail-top"><span>{tr(ddayOnly?'D-Day 자세히':'할 일 자세히')}</span><button className="icon-button" aria-label={tr('상세 패널 닫기')} onClick={()=>void close()}><Icon name="close" size={18}/></button></div>
  <div className="detail-body">
   <div className="detail-title"><button className={`check-circle ${task.completedAt?'checked':''}`} disabled={archived} aria-label={tr('상세 할 일 완료')} aria-pressed={!!task.completedAt} title={tr(task.completedAt?'완료 취소':'완료')} onClick={onToggle}>{task.completedAt&&<Icon name="check" size={14}/>}</button><textarea ref={titleRef} aria-label={tr('할 일 제목 수정')} value={title} maxLength={500} disabled={archived} rows={1} onFocus={()=>{editing.current=true;}} onBlur={commitTitle} onChange={e=>{setTitle(e.target.value);if(e.target.value.trim())request({title:e.target.value.trim()});}}/></div>
   <div className="detail-save" role="status" aria-live="polite" data-save-state={saveError?'error':pending?'saving':'saved'}><span className="detail-status-light" data-status-kind="local" data-state={localState} role="img" aria-label={localLabel} title={localLabel} tabIndex={0}><Icon name="completed" size={13}/></span><span className="detail-status-light" data-status-kind="sync" data-state={remoteStateLight} role="img" aria-label={remoteLabel} title={remoteLabel} tabIndex={0}><Icon name="cloud" size={13}/></span>{saveError&&<button onClick={()=>request({...failed.current})}>{tr('다시 저장')}</button>}</div>
   <TaskTags tags={taskTags(task)}/>
   <section className="detail-section detail-fields detail-schedule" aria-label={tr('일정')}><h3>{tr('일정')}</h3>
    <label><span><Icon name="calendar" size={16}/>{tr('예정일')}</span><input aria-label={tr('예정일')} type="date" value={task.scheduledDate??''} disabled={archived} onChange={e=>request({scheduledDate:e.target.value||null})}/></label>
    {!ddayOnly&&task.scheduledDate&&<div className="detail-time-row"><span><Icon name="timetable" size={16}/>{tr('시간')}</span><div><input aria-label={tr('시작 시간')} inputMode="numeric" placeholder="HH:mm" maxLength={5} value={start} disabled={archived} onChange={e=>{setStart(e.target.value);setTimeError('');}} onBlur={e=>{if(!e.currentTarget.parentElement?.contains(e.relatedTarget as Node|null))commitTime();}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();commitTime();}}}/><span>–</span><input aria-label={tr('종료 시간')} inputMode="numeric" placeholder="HH:mm" maxLength={5} value={end} disabled={archived} onChange={e=>{setEnd(e.target.value);setTimeError('');}} onBlur={e=>{if(!e.currentTarget.parentElement?.contains(e.relatedTarget as Node|null))commitTime();}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();commitTime();}}}/>{(task.scheduledStartMinute!=null||start||end)&&<button className="icon-button" aria-label={tr('시간 해제')} disabled={archived} onMouseDown={e=>e.preventDefault()} onClick={()=>{setStart('');setEnd('');setTimeError('');request({scheduledStartMinute:null,scheduledEndMinute:null});}}><Icon name="close" size={12}/></button>}</div></div>}
    {timeError&&<p className="detail-field-error" role="alert">{tr(timeError)}</p>}
    <label><span><Icon name={ddayOnly?'calendar':'flag'} size={16}/>{tr(ddayOnly?'기준일':'마감일')}</span><input aria-label={tr(ddayOnly?'기준일':'마감일')} type="date" value={task.deadlineDate??''} disabled={archived} onChange={e=>request({deadlineDate:e.target.value||null,ddayEnabled:e.target.value?!!task.ddayEnabled:false})}/></label>
    {!ddayOnly&&<div className="dday-controls"><button className="dday-toggle" disabled={archived} aria-label={tr('D-Day로 사용')} aria-pressed={!!task.ddayEnabled} title={task.ddayEnabled?tr('D-Day 화면에 표시 중입니다. 마감일을 기준으로 계산합니다.'):tr('켜면 D-Day 화면에 모아 표시합니다. 기준일이 없으면 예정일을 사용하고, 예정일도 없으면 오늘로 지정합니다.')} onClick={()=>request(ddayTogglePatch(task,today))}><Icon name="flag" size={16}/><span>{tr('D-Day로 사용')}</span><span className="toggle-track"><i/></span></button></div>}
    {dDay(task,today)&&<div className="deadline-summary">{tr('마감까지 ')}<strong>{dDay(task,today)}</strong></div>}
   </section>
   <section className="detail-section detail-fields detail-classification" aria-label={tr('분류')}><h3>{tr('분류')}</h3>
    <label><span><Icon name="folder" size={16}/>{tr('카테고리')}</span><select style={categoryFamilyStyle(categories.find(c=>c.id===task.categoryId)?.name??'Inbox')} aria-label={tr('카테고리 선택')} value={task.categoryId} disabled={archived} onChange={e=>request({categoryId:e.target.value,sectionId:null})}>{categories.map(c=><option value={c.id} key={c.id} style={categoryFamilyStyle(c.name)}>{c.name}</option>)}</select></label>
    <label><span><Icon name="inbox" size={16}/>{tr('섹션 / 이동 위치')}</span><select style={categoryFamilyStyle(categories.find(c=>c.id===task.categoryId)?.name??'Inbox')} aria-label={tr('섹션 선택')} value={task.sectionId??''} disabled={archived} title={tr('다른 카테고리의 섹션을 선택하면 소속도 함께 변경됩니다.')} onChange={e=>{const value=e.target.value;if(!value){request({sectionId:null});return;}const category=categories.find(c=>`category:${c.id}`===value);if(category){request({categoryId:category.id,sectionId:null});return;}const section=active(data.sections).find(s=>s.id===value&&categories.some(c=>c.id===s.categoryId));if(section)request({categoryId:section.categoryId,sectionId:section.id});}}><option value="" style={categoryFamilyStyle(categories.find(c=>c.id===task.categoryId)?.name??'Inbox')}>{tr('현재 카테고리 · 섹션 없음')}</option>{categories.map(c=><optgroup key={c.id} label={c.name} style={categoryFamilyStyle(c.name)}><option value={`category:${c.id}`} style={categoryFamilyStyle(c.name)}>{c.name} {tr(' · 섹션 없이 배치')}</option>{active(data.sections).filter(s=>s.categoryId===c.id).map(s=><option key={s.id} value={s.id} style={categoryFamilyStyle(c.name)}>{c.name} / {s.name}</option>)}</optgroup>)}</select></label>
   </section>
   <TaskNotesEditor value={task.notes} disabled={archived} attachments={attachments} onAttachment={onAttachment} onDeleteAttachment={onDeleteAttachment} onChange={notes=>patch({notes})}/>
  </div>
  <div className="detail-bottom"><small title={`${tr('최근 수정')} · ${new Date(task.updatedAt).toLocaleString(localeTag())}`}>{new Date(task.createdAt).toLocaleDateString(localeTag())}{tr('에 만들었어요')}</small>{archived?<button className="primary" onClick={onRestore}>{tr('복원하기')}</button>:ddayOnly?<button className="text-button subtle-danger" onClick={onRemoveDday}>{tr('D-Day에서 제외…')}</button>:<button className="text-button subtle-danger" onClick={onTrash}><Icon name="trash" size={15}/>{tr('휴지통으로 이동')}</button>}</div>
 </aside>;
}
