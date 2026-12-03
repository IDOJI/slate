import {SearchableOrganizationField} from './SearchableOrganizationField';
import {categoryFamilyStyle} from './categoryFamilies';
import {useEffect,useMemo,useRef,useState,type ComponentType} from 'react';
import {active,dDay,dayDifference} from './domain';
import {t as tr,localeTag} from './i18n';
import {TaskNotesEditor} from './TaskNotesEditor';
import {TaskTags} from './TaskTags';
import {taskTags} from './taskTagModel';
import {detailMinute,detailTimePatch} from './taskDetailModel';
import {ddayTogglePatch} from './ddayActions';
import {localDetailLight,syncDetailLight} from './detailStatus';
import type {Attachment} from './attachments';
import type {Snapshot,Task} from './types';
import {organizationDestination,sidebarLists} from './organizationModel';
import {PriorityEditor} from './PriorityEditor';
import type {PriorityValue} from './priorityValue';
import './organization-detail.css';
import type {ChecklistTransfer} from './checklistTransfer';
import {timetableCandidates} from './timetable';

type Props={onTransfer?:ChecklistTransfer;studySlot?:boolean;onStudyMaterial?:()=>void;Icon:ComponentType<{name:string;size?:number}>;ddayOnly:boolean;onRemoveDday:()=>void;archived:boolean;task:Task;data:Snapshot;today:string;attachments:Attachment[];onAttachment:(file:File,data:string)=>void;onDeleteAttachment:(id:string)=>void;onClose:()=>void;onPatch:(patch:Partial<Task>,expectedNotes?:string,expectedOrganization?:{categoryId:string;sectionId:string|null})=>Promise<void>;onToggle:()=>void;onTrash:()=>void;onRestore:()=>void;onPriorityChange?:(value:PriorityValue,expected:PriorityValue)=>Promise<void>;onDiscardedWrite?:()=>void;remoteState?:{authenticated:boolean;busy:boolean;pendingCount:number;lastError:string|null}|null};
export function TaskDetail({onTransfer,Icon,ddayOnly,onRemoveDday,archived,task,data,today,attachments,onAttachment,onDeleteAttachment,onClose,onPatch,onToggle,onTrash,onRestore,remoteState,onPriorityChange,onDiscardedWrite,studySlot,onStudyMaterial}:Props){
 const destinations=useMemo(()=>{
  if(!onTransfer||archived)return [];
  const projects=new Map(data.categories.map(row=>[row.id,row.id==='inbox'?tr('수집함'):row.name]));
  const groups=new Map(data.sections.map(row=>[row.id,row.name]));
  return timetableCandidates(data).filter(row=>row.id!==task.id).map(row=>({
   id:row.id,title:row.title,location:[projects.get(row.categoryId),row.sectionId&&groups.get(row.sectionId)].filter(Boolean).join(' / '),
  })).sort((a,b)=>a.location.localeCompare(b.location)||a.title.localeCompare(b.title));
 },[data.categories,data.sections,data.tasks,task.id,!!onTransfer,archived,localeTag()]);
 const categories=active(data.categories).sort((a,b)=>a.name.localeCompare(b.name,'ko',{sensitivity:'base'})||a.id.localeCompare(b.id,'en'));
 const [title,setTitle]=useState(task.title),[pending,setPending]=useState(0),[saveError,setSaveError]=useState('');
 const [start,setStart]=useState(detailMinute(task.scheduledStartMinute)),[end,setEnd]=useState(detailMinute(task.scheduledEndMinute)),[timeError,setTimeError]=useState('');
 const [organization,setOrganization]=useState({categoryId:task.categoryId,sectionId:task.sectionId}),[organizationBusy,setOrganizationBusy]=useState(false),[organizationError,setOrganizationError]=useState('');
 const organizationEditing=useRef(false),organizationTask=useRef(task.id);
 const organizationInFlight=useRef(false),organizationBaseline=useRef({categoryId:task.categoryId,sectionId:task.sectionId});
 useEffect(()=>{if(organizationTask.current!==task.id||!organizationEditing.current){organizationTask.current=task.id;organizationEditing.current=false;setOrganization({categoryId:task.categoryId,sectionId:task.sectionId});organizationBaseline.current={categoryId:task.categoryId,sectionId:task.sectionId};setOrganizationError('');}},[task.id,task.categoryId,task.sectionId]);
 const failedExpectedNotes=useRef<string|undefined>(undefined);
 const titleRef=useRef<HTMLTextAreaElement>(null),editing=useRef(false),sequence=useRef(0),latest=useRef(new Map<string,number>()),failed=useRef<Partial<Task>>({}),requests=useRef(new Set<Promise<void>>());
 useEffect(()=>{if(!editing.current)setTitle(task.title);},[task.title]);
 useEffect(()=>{const input=titleRef.current;if(input){input.style.height='0px';input.style.height=Math.min(160,Math.max(36,input.scrollHeight))+'px';}},[title]);
 useEffect(()=>{setStart(detailMinute(task.scheduledStartMinute));setEnd(detailMinute(task.scheduledEndMinute));setTimeError('');},[task.scheduledStartMinute,task.scheduledEndMinute,task.scheduledDate]);
 function patch(value:Partial<Task>,expectedNotes?:string,expectedOrganization?:typeof organization):Promise<void>{
  const id=++sequence.current;if(Object.hasOwn(value,'notes'))failedExpectedNotes.current=expectedNotes;for(const key of Object.keys(value)){latest.current.set(key,id);delete (failed.current as Record<string,unknown>)[key];}setPending(n=>n+1);setSaveError('');
  const work=Promise.resolve().then(()=>onPatch(value,expectedNotes,expectedOrganization)).then(()=>{if(Object.hasOwn(value,'categoryId')&&Object.hasOwn(value,'sectionId')){organizationEditing.current=false;setOrganizationError('');}}).catch(error=>{for(const key of Object.keys(value))if(latest.current.get(key)===id)(failed.current as Record<string,unknown>)[key]=(value as Record<string,unknown>)[key];if(Object.keys(failed.current).length)setSaveError(error instanceof Error?error.message:String(error));throw error;}).finally(()=>{requests.current.delete(work);setPending(n=>n-1);setSaveError(Object.keys(failed.current).length?tr('일부 변경이 저장되지 않았습니다.'):'');});requests.current.add(work);return work;
 }
 const saveOrganization=async(value:typeof organization=organization)=>{
  if(archived||organizationInFlight.current)return;
  if(value.categoryId===task.categoryId&&value.sectionId===task.sectionId){cancelOrganization();return;}
  if(!organizationEditing.current)organizationBaseline.current={categoryId:task.categoryId,sectionId:task.sectionId};
  organizationEditing.current=true;setOrganization(value);
  organizationInFlight.current=true;setOrganizationBusy(true);setOrganizationError('');
  try{if(task.categoryId!==organizationBaseline.current.categoryId||task.sectionId!==organizationBaseline.current.sectionId)throw Error('프로젝트·그룹이 다른 곳에서 변경되었습니다. 취소 후 다시 선택해 주세요.');const destination=organizationDestination(data.categories,data.sections,value.categoryId,value.sectionId);await patch(destination,undefined,organizationBaseline.current);organizationEditing.current=false;}
  catch(error){setOrganizationError(error instanceof Error?error.message:String(error));}
  finally{organizationInFlight.current=false;setOrganizationBusy(false);}
 };
 const cancelOrganization=()=>{const discarded='categoryId'in failed.current||'sectionId'in failed.current;organizationEditing.current=false;setOrganization({categoryId:task.categoryId,sectionId:task.sectionId});setOrganizationError('');delete failed.current.categoryId;delete failed.current.sectionId;if(!Object.keys(failed.current).length){setSaveError('');if(discarded)onDiscardedWrite?.();}};
 const request=(value:Partial<Task>,expectedNotes?:string)=>{void patch(value,expectedNotes).catch(()=>{});};
 const commitTime=()=>{const result=detailTimePatch(task,start,end);setTimeError(result.error);if(result.patch)request(result.patch);};
 const close=async()=>{cancelOrganization();await Promise.allSettled([...requests.current]);if(Object.keys(failed.current).length){try{await patch({...failed.current},failedExpectedNotes.current);}catch{return;}}onClose();};
 const commitTitle=()=>{editing.current=false;const value=title.trim();if(!value)setTitle(task.title);else if(value!==task.title)request({title:value});};
 const localState=localDetailLight(pending,saveError,archived),remoteStateLight=syncDetailLight(remoteState);
 const localLabel=tr('로컬 저장')+' · '+tr(archived?'휴지통에 보관됨':saveError?'저장 실패':pending?'저장 중…':'로컬 저장됨');
 const remoteLabel=tr('온라인 동기화')+' · '+tr(remoteStateLight==='error'?'동기화 확인 필요':remoteStateLight==='pending'?'동기화 대기 중':remoteStateLight==='ready'?'동기화 연결됨':'동기화 연결 안 됨');
 return <aside className="detail-panel detail-polished" aria-label={tr(ddayOnly?'D-Day 자세히':'할 일 자세히')}>
  <div className="detail-top"><span>{tr(ddayOnly?'D-Day 자세히':'할 일 자세히')}</span><button className="icon-button" aria-label={tr('상세 패널 닫기')} disabled={organizationBusy} onClick={()=>void close()}><Icon name="close" size={18}/></button></div>
  <div className="detail-body">
   <div className="detail-title"><button className={`check-circle ${task.completedAt?'checked':''}`} disabled={archived} aria-label={tr('상세 할 일 완료')} aria-pressed={!!task.completedAt} title={tr(task.completedAt?'완료 취소':'완료')} onClick={onToggle}>{task.completedAt&&<Icon name="check" size={14}/>}</button><textarea ref={titleRef} aria-label={tr('할 일 제목 수정')} value={title} maxLength={500} disabled={archived} rows={1} onFocus={()=>{editing.current=true;}} onBlur={commitTitle} onChange={e=>{setTitle(e.target.value);if(e.target.value.trim())request({title:e.target.value.trim()});}}/></div>
   <div className="detail-save" role="status" aria-live="polite" data-save-state={saveError?'error':pending?'saving':'saved'}><span className="detail-status-light" data-status-kind="local" data-state={localState} role="img" aria-label={localLabel} title={localLabel} tabIndex={0}><Icon name="completed" size={13}/></span><span className="detail-status-light" data-status-kind="sync" data-state={remoteStateLight} role="img" aria-label={remoteLabel} title={remoteLabel} tabIndex={0}><Icon name="cloud" size={13}/></span>{saveError&&Object.keys(failed.current).some(key=>key!=='categoryId'&&key!=='sectionId')&&<button onClick={()=>{const {categoryId:ignoredProject,sectionId:ignoredGroup,...fields}=failed.current;request(fields,failedExpectedNotes.current);}}>{tr('다시 저장')}</button>}</div>
   <TaskTags tags={taskTags(task)}/>
   <section className="detail-section detail-fields detail-schedule" aria-label={tr('일정')}><h3>{tr('일정')}</h3>
    <label><span><Icon name="calendar" size={16}/>{tr('예정일')}</span><input aria-label={tr('예정일')} type="date" value={task.scheduledDate??''} disabled={archived} onChange={e=>request({scheduledDate:e.target.value||null})}/></label>
    {!ddayOnly&&task.scheduledDate&&<div className="detail-time-row"><span><Icon name="timetable" size={16}/>{tr('시간')}</span><div><input aria-label={tr('시작 시간')} inputMode="numeric" placeholder="HH:mm" maxLength={5} value={start} disabled={archived} onChange={e=>{setStart(e.target.value);setTimeError('');}} onBlur={e=>{if(!e.currentTarget.parentElement?.contains(e.relatedTarget as Node|null))commitTime();}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();commitTime();}}}/><span>–</span><input aria-label={tr('종료 시간')} inputMode="numeric" placeholder="HH:mm" maxLength={5} value={end} disabled={archived} onChange={e=>{setEnd(e.target.value);setTimeError('');}} onBlur={e=>{if(!e.currentTarget.parentElement?.contains(e.relatedTarget as Node|null))commitTime();}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();commitTime();}}}/>{(task.scheduledStartMinute!=null||start||end)&&<button className="icon-button" aria-label={tr('시간 해제')} disabled={archived} onMouseDown={e=>e.preventDefault()} onClick={()=>{setStart('');setEnd('');setTimeError('');request({scheduledStartMinute:null,scheduledEndMinute:null});}}><Icon name="close" size={12}/></button>}</div></div>}
    {timeError&&<p className="detail-field-error" role="alert">{tr(timeError)}</p>}
    <label><span><Icon name={ddayOnly?'calendar':'flag'} size={16}/>{tr(ddayOnly?'기준일':'마감일')}</span><input aria-label={tr(ddayOnly?'기준일':'마감일')} type="date" value={task.deadlineDate??''} disabled={archived} onChange={e=>request({deadlineDate:e.target.value||null,ddayEnabled:e.target.value?!!task.ddayEnabled:false})}/></label>
    {!ddayOnly&&<div className="dday-controls"><button className="dday-toggle" disabled={archived} aria-label={tr('D-Day로 사용')} aria-pressed={!!task.ddayEnabled} title={task.ddayEnabled?tr('D-Day 화면에 표시 중입니다. 마감일을 기준으로 계산합니다.'):tr('켜면 D-Day 화면에 모아 표시합니다. 기준일이 없으면 예정일을 사용하고, 예정일도 없으면 오늘로 지정합니다.')} onClick={()=>request(ddayTogglePatch(task,today))}><Icon name="flag" size={16}/><span>{tr('D-Day로 사용')}</span><span className="toggle-track"><i/></span></button></div>}
    {dDay(task,today)&&<div className="deadline-summary">{task.deadlineDate&&dayDifference(task.deadlineDate,today)<0?<strong>{tr('{0}일 지남',-dayDifference(task.deadlineDate,today))}</strong>:<>{tr('마감까지 ')}<strong>{dDay(task,today)}</strong></>}</div>}
   </section>
   <section className="detail-section detail-fields detail-classification organization-detail" aria-label={tr('소속')}><h3>{tr('소속')}</h3>
    <label><span><Icon name="folder" size={16}/>{tr('영역')}</span><SearchableOrganizationField label={tr('영역 검색')} placeholder={tr('영역 검색…')} style={categoryFamilyStyle(categories.find(c=>c.id===organization.categoryId)?.name??'Inbox')} value={organization.categoryId} options={categories.map(category=>({value:category.id,label:category.name}))} disabled={archived} busy={organizationBusy} onSelect={categoryId=>void saveOrganization({categoryId,sectionId:categoryId===organization.categoryId?organization.sectionId:null})}/></label>
    <label><span><Icon name="inbox" size={16}/>{tr('목록')}</span><SearchableOrganizationField label={tr('목록 검색')} placeholder={tr('목록 검색…')} value={organization.sectionId??''} options={[{value:'',label:tr('목록 없음')},...sidebarLists(data.sections,organization.categoryId).map(section=>({value:section.id,label:section.name}))]} disabled={archived} busy={organizationBusy} onSelect={sectionId=>void saveOrganization({...organization,sectionId:sectionId||null})}/></label>
    {organizationError&&<><p className="detail-field-error" role="alert">{tr('소속을 저장하지 못했습니다. 선택한 내용은 유지됩니다.')}<br/>{tr(organizationError)}</p><div className="organization-retry"><button type="button" className="text-button" disabled={organizationBusy} onClick={cancelOrganization}>{tr('선택 취소')}</button><button type="button" className="secondary" disabled={organizationBusy} onClick={()=>void saveOrganization()}>{tr('다시 저장')}</button></div></>}


   </section>
   {onPriorityChange&&<PriorityEditor task={task} disabled={archived} onChange={onPriorityChange}/>}
   {onStudyMaterial&&<button type="button" className="text-button study-material-open" onClick={onStudyMaterial}>{tr('Daily Study에서 자료 열기')}</button>}
   <TaskNotesEditor destinations={destinations} onTransfer={onTransfer} value={task.notes} disabled={archived} attachments={attachments} onAttachment={onAttachment} onDeleteAttachment={onDeleteAttachment} onChange={(notes,expectedNotes)=>patch({notes},expectedNotes)}/>
  </div>
  <div className="detail-bottom"><small title={`${tr('최근 수정')} · ${new Date(task.updatedAt).toLocaleString(localeTag())}`}>{new Date(task.createdAt).toLocaleDateString(localeTag())}{tr('에 만들었어요')}</small>{archived?<button className="primary" onClick={onRestore}>{tr('복원하기')}</button>:ddayOnly?<button className="text-button subtle-danger" onClick={onRemoveDday}>{tr('D-Day에서 제외…')}</button>:<button className="text-button subtle-danger" onClick={onTrash}><Icon name="trash" size={15}/>{tr(studySlot?'날짜 배정 해제':'휴지통으로 이동')}</button>}</div>
 </aside>;
}
