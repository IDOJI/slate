import {useEffect,useRef,useState,type FormEvent} from 'react';
import {bridge} from './bridge';
import {dateKey} from './domain';
import {chooseDailyBook,examPreviewRows,isStudyRepeat,newExamEntry,newExamStep,previewExam,previewStageAssignment,validateExamDestination,
  type DailyBook,type DailyMaterial,type ExamDraft,type ExamEntry,type ExamPreview,type StageAssignment,type StudyDetail,type StudyDestination} from './examPlan';
import {t as tr,weekdayLabels} from './i18n';
import {studyGroups,studyProjects,type SavedStudyPlan} from './studyPlan';
import {studyDestination} from './StudyPlanView';
import {minuteLabel} from './timetable';
import type {Category,Section,Task} from './types';
import {V2Dialog} from './V2Dialog';

function DestinationFields({value,change,categories,sections}:{value:StudyDestination;change:(value:StudyDestination)=>void;categories:Category[];sections:Section[]}) {
  const groups=studyGroups(sections,value.categoryId);
  return <>
    <label>{tr("프로젝트")}<select aria-label={tr('프로젝트')} value={value.categoryId} onChange={event=>change({categoryId:event.target.value,sectionId:null})}>
      {studyProjects(categories).map(project=><option key={project.id} value={project.id}>{project.id==='inbox'?tr('수집함'):project.name}</option>)}
    </select></label>
    <label>{tr("그룹")}<select aria-label={tr('그룹')} value={value.sectionId??''} onChange={event=>change({categoryId:value.categoryId,sectionId:event.target.value||null})}>
      <option value="">{tr("그룹 없음")}</option>
      {groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
    </select></label>
  </>;
}

function MaterialPicker({value,change}:{value:DailyMaterial|null;change:(value:DailyMaterial|null)=>void}) {
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<DailyMaterial[]>([]);
  const [issue,setIssue]=useState('');
  useEffect(()=>{
    if(!query.trim()){setResults([]);setIssue('');return;}
    let active=true;
    const timer=setTimeout(()=>{
      void bridge<DailyMaterial[]>('study.materials',{query:query.trim()}).then(rows=>{
        if(active){setResults(rows);setIssue(rows.length?'':'검색 결과가 없습니다.');}
      }).catch(()=>{if(active){setResults([]);setIssue('Daily Study 자료를 불러오지 못했습니다.');}});
    },250);
    return()=>{active=false;clearTimeout(timer);};
  },[query]);
  return <div className="exam-material-picker">
    {value ? <div className="study-inline"><span>{value.title}</span><button type="button" className="text-button" onClick={()=>{change(null);setQuery('');}}>{tr("연결 해제")}</button></div> :
      <label>{tr("Daily Study 영어 자료")}<input value={query} onChange={event=>setQuery(event.target.value)} placeholder={tr("기존 자료 제목으로 검색")} maxLength={150}/></label>}
    {!value&&results.length>0&&<ul>{results.map(item=><li key={item.id}><button type="button" className="text-button" onClick={()=>change(item)}>{item.title}</button></li>)}</ul>}
    {!value&&issue&&<small role="status">{tr(issue)}</small>}
  </div>;
}

type ExamEntryDraft=ExamEntry & {stageTitle:string;customDestination?:boolean;selectedMaterial?:DailyMaterial|null};

function withPendingStep(entry:ExamEntryDraft,book?:DailyBook):ExamEntryDraft {
  return entry.stageTitle.trim()?{...entry,steps:[...entry.steps,newExamStep(entry.stageTitle,book)],stageTitle:''}:entry;
}

function ExamEntryFields({entry,book,books,canLink,categories,sections,focusTitle,onChange,onRemove}:{
  entry:ExamEntryDraft;book?:DailyBook;books:DailyBook[];canLink:boolean;
  categories:Category[];sections:Section[];focusTitle:boolean;
  onChange:(patch:Partial<ExamEntryDraft>)=>void;onRemove:()=>void;
}) {
  const composer=useRef<HTMLInputElement>(null);
  const nameLabel=entry.repeat?tr('매일 할 공부'):tr('교재 이름');
  const count=Number(entry.last)-Number(entry.first||1)+1;
  function addStep() {
    onChange(withPendingStep(entry,book));
    composer.current?.focus();
  }
  return <div className="exam-entry" role="group" aria-label={entry.title||(entry.repeat?tr('매일 반복'):tr('교재'))}>
    <div className="exam-entry-heading">
      <input className="exam-entry-title" aria-label={nameLabel} placeholder={entry.repeat?tr('예: 영어 문장 낭독'):tr('교재 이름')}
        autoFocus={focusTitle} value={entry.title} required maxLength={350} onChange={event=>onChange({title:event.target.value})}/>
      <button type="button" className="text-button exam-remove" aria-label={tr('{0} 제거',entry.title||nameLabel)} onClick={onRemove}>×</button>
    </div>
    {!entry.repeat&&<>
      <div className="exam-range">
        {book?<span>{tr('{0}개 챕터',book.chapters.length)}</span>:<>
          <span>{tr('챕터')}</span>
          <input aria-label={tr('첫 챕터')} type="number" min="1" placeholder="1" value={entry.first} onChange={event=>onChange({first:event.target.value})}/>
          <span aria-hidden="true">–</span>
          <input aria-label={tr('마지막 챕터')} type="number" min={Number(entry.first)||1} required={!!entry.first} placeholder={tr('끝')} value={entry.last} onChange={event=>onChange({last:event.target.value})}/>
          <small>{entry.last&&Number.isSafeInteger(count)&&count>0?tr('총 {0}챕터',count):!entry.last&&!entry.first?tr('나중에 배정 가능'):null}</small>
        </>}
      </div>
      <ul className="exam-step-list" aria-label={tr('공부 단계')}>
        {entry.steps.map((step,index)=><li key={step.id}>
          <span className="exam-step-dot" aria-hidden="true"/>
          <input aria-label={tr('공부 단계 {0}',index+1)} value={step.title} required maxLength={140} onChange={event=>onChange({steps:entry.steps.map(value=>value.id===step.id?{...value,title:event.target.value}:value)})}/>
          {book&&<select aria-label={tr('Daily Study 단계 {0}',index+1)} value={step.step} onChange={event=>onChange({steps:entry.steps.map(value=>value.id===step.id?{...value,step:event.target.value}:value)})}>
            <option value="">{tr('연결할 단계')}</option>
            {book.steps.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
          </select>}
          <button type="button" className="text-button" aria-label={tr('공부 단계 {0} 제거',index+1)} onClick={()=>onChange({steps:entry.steps.filter(value=>value.id!==step.id)})}>×</button>
        </li>)}
        <li className="exam-step-add">
          <span className="exam-step-dot" aria-hidden="true"/>
          <input ref={composer} aria-label={tr('새 공부 단계')} placeholder={tr('공부 단계 추가…')}
            value={entry.stageTitle} maxLength={140} onChange={event=>onChange({stageTitle:event.target.value})}
            onKeyDown={event=>{
              if(event.key!=='Enter'||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;
              event.preventDefault();
              if(!event.repeat&&entry.stageTitle.trim())addStep();
            }}/>
          <button type="button" className="text-button" disabled={!entry.stageTitle.trim()} onClick={addStep}>{tr('추가')}</button>
        </li>
      </ul>
    </>}
    <details className="exam-entry-options">
      <summary>{[tr('항목 설정'),book?.title,entry.selectedMaterial?.title,entry.customDestination&&studyDestination(entry.categoryId,entry.sectionId,categories,sections)].filter(Boolean).join(' · ')}</summary>
      {!entry.repeat&&books.length>0&&<label>{tr('Daily Study 교재')}
        <select value={entry.book} onChange={event=>{
          const selected=books.find(item=>item.id===event.target.value);
          const draft=withPendingStep(entry,book);
          const linked=chooseDailyBook(draft,selected);
          const title=selected&&(!entry.title.trim()||entry.title===book?.title)?selected.title:entry.title;
          onChange({...linked,title,stageTitle:draft.stageTitle});
        }}>
          <option value="">{tr('직접 입력')}</option>
          {books.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>}
      {entry.repeat&&canLink&&<MaterialPicker value={entry.selectedMaterial??null} change={material=>onChange({material:material?.id??'',selectedMaterial:material})}/>}
      <div className="study-inline">
        <DestinationFields categories={categories} sections={sections} value={entry}
          change={destination=>onChange({...destination,customDestination:true})}/>
      </div>
    </details>
  </div>;
}

export function ExamPlanDialog({date,defaultProject,plan,categories,sections,canLink,onClose,onLegacy,onSave}:{
  date:string;defaultProject:string;plan:SavedStudyPlan|null;categories:Category[];sections:Section[];canLink:boolean;
  onClose:()=>void;onLegacy:()=>void;onSave:(preview:ExamPreview)=>Promise<void>;
}) {
  const [exam,setExam]=useState<ExamDraft>(()=>({
    id:plan?.exam?.id??crypto.randomUUID(),name:plan?.exam?.title??'',day:plan?.exam?.deadlineDate??'',
    startDay:date<dateKey()?dateKey():date,categoryId:plan?.exam?.categoryId??defaultProject,sectionId:plan?.exam?.sectionId??null,
    weekdays:[1,2,3,4,5],time:'19:00',minutes:'120',
  }));
  const [entries,setEntries]=useState<ExamEntryDraft[]>([]);
  const [newEntryId,setNewEntryId]=useState('');
  const [books,setBooks]=useState<DailyBook[]>([]);
  const [catalogIssue,setCatalogIssue]=useState('');
  const [preview,setPreview]=useState<ExamPreview|null>(null);
  const [issue,setIssue]=useState('');
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  const previewHeading=useRef<HTMLHeadingElement>(null);
  const editButton=useRef<HTMLButtonElement>(null);
  const returningToEditor=useRef(false);
  useEffect(()=>{
    if(preview)previewHeading.current?.focus();
    else if(returningToEditor.current){editButton.current?.focus();returningToEditor.current=false;}
  },[preview]);
  useEffect(()=>{
    if(!canLink)return;
    let active=true;
    void bridge<DailyBook[]>('study.catalog').then(value=>{if(active)setBooks(value);})
      .catch(()=>{if(active)setCatalogIssue('Daily Study를 연결하려면 두 Mac 앱을 업데이트해 주세요.');});
    return()=>{active=false;};
  },[canLink]);

  function patchEntry(id:string,patch:Partial<ExamEntryDraft>) {
    setEntries(current=>current.map(item=>item.id===id?{...item,...patch}:item));
    setIssue('');
  }

  function addEntry(repeat:boolean) {
    const entry={...newExamEntry(exam,repeat),stageTitle:''};
    setEntries(current=>[...current,entry]);
    setNewEntryId(entry.id);
    setIssue('');
  }

  function changeDestination(destination:StudyDestination) {
    setExam(current=>({...current,...destination}));
    setEntries(current=>current.map(entry=>entry.customDestination?entry:{...entry,...destination}));
    setIssue('');
  }

  function schedule(event:FormEvent) {
    event.preventDefault();
    try{
      if(exam.startDay<dateKey())throw Error('시작일을 오늘 이후로 정해 주세요.');
      if(!validateExamDestination(exam,categories,sections)||!entries.every(entry=>validateExamDestination(entry,categories,sections)))throw Error('선택한 프로젝트·그룹을 확인해 주세요.');
      const drafts=entries.map(entry=>withPendingStep(entry,books.find(book=>book.id===entry.book)));
      setEntries(drafts);
      setPreview(previewExam(exam,drafts,books));
      setIssue('');
    }catch(error){setIssue(String((error as Error).message));}
  }

  async function save() {
    if(!preview||saving.current)return;
    saving.current=true;setBusy(true);setIssue('');
    try{await onSave(preview);onClose();}
    catch(error){setIssue(String((error as Error).message));}
    finally{saving.current=false;setBusy(false);}
  }

  const destinationFields={categories,sections};
  const error=issue&&<p className="inline-error" role="alert">{tr(issue)}</p>;
  return <V2Dialog title={plan?tr('시험에 공부 추가'):tr('시험 공부 계획')} className="study-plan-dialog exam-plan-dialog" busy={busy} onClose={onClose}>
    {preview ? <section>
      <h3 ref={previewHeading} tabIndex={-1}>{tr("날짜별 미리보기")}</h3>
      <div className="study-preview-scroll" tabIndex={0} aria-label={tr("날짜별 분량")}>
        <table><thead><tr><th>{tr("날짜")}</th><th>{tr("시간")}</th><th>{tr("공부할 일")}</th><th>{tr("분량")}</th></tr></thead>
          <tbody>{examPreviewRows(preview).map(row=><tr key={row.id}>
            <td>{row.day??tr('미배정')}</td><td>{row.start===null||row.end===null?'—':minuteLabel(row.start)+'–'+minuteLabel(row.end)}</td>
            <td>{row.title}</td><td>{row.chapters||(isStudyRepeat(row.id)?tr('매일'):'—')}</td>
          </tr>)}</tbody></table>
      </div>
      {error}
      <div className="button-row">
        <button type="button" disabled={busy} onClick={()=>{returningToEditor.current=true;setNewEntryId('');setPreview(null);setIssue('');}}>{tr("분량 수정")}</button>
        <button type="button" className="primary" disabled={busy} onClick={()=>void save()}>{tr("한 번에 저장")}</button>
      </div>
    </section> : <form onSubmit={schedule}>
      {!plan&&<>
        <div className="study-inline">
          <label>{tr("시험 이름")}<input value={exam.name} maxLength={450} required onChange={event=>setExam({...exam,name:event.target.value})}/></label>
          <label>{tr("시험일")}<input type="date" min={exam.startDay} value={exam.day} required onChange={event=>setExam({...exam,day:event.target.value})}/></label>
        </div>
        <details className="exam-options exam-destination"><summary>{tr('저장 위치')} · {studyDestination(exam.categoryId,exam.sectionId,categories,sections)}</summary>
          <div className="study-inline"><DestinationFields {...destinationFields} value={exam} change={changeDestination}/></div>
        </details>
      </>}
      {[false,true].map(repeat=>{
        const heading=repeat?tr('매일 공부'):tr('교재 공부');
        return <section key={String(repeat)} className="exam-entries" aria-label={heading}>
          <div className="exam-section-heading">
            <div><h3>{heading}</h3>
              <p>{repeat?tr('시작일부터 시험 전날까지 주말에도 반복합니다.'):tr('선택한 요일에 챕터를 나눠 공부합니다.')}</p>
            </div>
            <button type="button" className="exam-add" onClick={()=>addEntry(repeat)}>{repeat?tr('+ 매일 공부 추가'):tr('+ 교재 추가')}</button>
          </div>
          <div className="exam-entry-list">
            {entries.filter(entry=>entry.repeat===repeat).map(entry=><ExamEntryFields key={entry.id} entry={entry}
              book={books.find(book=>book.id===entry.book)} books={books} canLink={canLink&&!catalogIssue}
              {...destinationFields} focusTitle={entry.id===newEntryId}
              onChange={patch=>patchEntry(entry.id,patch)}
              onRemove={()=>{setEntries(current=>current.filter(item=>item.id!==entry.id));setIssue('');}}/>)}
          </div>
        </section>;
      })}
      {catalogIssue&&<p className="study-plan-note">{tr(catalogIssue)}</p>}
      <details className="exam-options"><summary>{tr("공부 요일·시간")}</summary>
        <ScheduleFields exam={exam} change={setExam}/>
      </details>
      {error}
      <div className="button-row">
        {!plan&&<button type="button" className="text-button" onClick={onLegacy}>{tr("쪽·문제·단원 나누기")}</button>}
        <button ref={editButton} className="primary">{tr("날짜별 미리보기")}</button>
      </div>
    </form>}
  </V2Dialog>;
}

export function StageAssignmentDialog({task,detail,examTask,onClose,onSave}:{
  task:Task;detail:StudyDetail;examTask:Task;onClose:()=>void;onSave:(preview:StageAssignment)=>Promise<void>;
}) {
  const [exam,setExam]=useState<ExamDraft>(()=>({
    id:examTask.id,name:examTask.title,day:examTask.deadlineDate??'',startDay:dateKey(),
    categoryId:task.categoryId,sectionId:task.sectionId,weekdays:[1,2,3,4,5],time:'19:00',minutes:'60',
  }));
  const [first,setFirst]=useState('');
  const [last,setLast]=useState('');
  const [preview,setPreview]=useState<StageAssignment|null>(null);
  const [issue,setIssue]=useState('');
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  function prepare(event:FormEvent) {
    event.preventDefault();
    try{
      setPreview(previewStageAssignment(task,detail,exam,first,last));
      setIssue('');
    }catch(error){setIssue((error as Error).message);}
  }
  async function save() {
    if(!preview||saving.current)return;
    saving.current=true;setBusy(true);
    try{await onSave(preview);onClose();}
    catch(error){setIssue((error as Error).message);}
    finally{saving.current=false;setBusy(false);}
  }
  return <V2Dialog title={tr("챕터 분량 배정")} onClose={onClose} busy={busy} className="study-plan-dialog exam-plan-dialog">
    <p>{task.title}</p>
    {preview?<div>
      <div className="study-preview-scroll" tabIndex={0}>
        <table><thead><tr><th>{tr("날짜")}</th><th>{tr("챕터")}</th></tr></thead><tbody>{preview.slots.map(slot=><tr key={slot.id}>
          <td>{slot.day}</td><td>{preview.items.filter(item=>slot.items.includes(item.id)).map(item=>item.title).join(', ')}</td>
        </tr>)}</tbody></table>
      </div>
      {issue&&<p role="alert" className="inline-error">{tr(issue)}</p>}
      <div className="button-row"><button type="button" disabled={busy} onClick={()=>{setPreview(null);setIssue('');}}>{tr("수정")}</button>
        <button type="button" className="primary" disabled={busy} onClick={()=>void save()}>{tr("저장")}</button></div>
    </div>:<form onSubmit={prepare}>
      {!detail.stage&&<div className="study-inline">
        <label>{tr("새 첫 챕터")}<input type="number" min="1" placeholder="1" value={first} onChange={event=>setFirst(event.target.value)}/></label>
        <label>{tr("새 마지막 챕터")}<input type="number" min="1" placeholder={tr("선택")} value={last} onChange={event=>setLast(event.target.value)}/></label>
      </div>}
      <ScheduleFields exam={exam} change={setExam}/>
      {issue&&<p role="alert" className="inline-error">{tr(issue)}</p>}
      <div className="button-row"><button className="primary">{tr("날짜별 미리보기")}</button></div>
    </form>}
  </V2Dialog>;
}

function ScheduleFields({exam,change}:{exam:ExamDraft;change:(exam:ExamDraft)=>void}) {
  const labels=weekdayLabels(true);
  return <>
    <div className="study-inline">
      <label>{tr("시작일")}<input type="date" min={dateKey()} required value={exam.startDay} onChange={event=>change({...exam,startDay:event.target.value})}/></label>
      <label>{tr("시작 시각")}<input type="time" value={exam.time} onChange={event=>change({...exam,time:event.target.value})}/></label>
      {exam.time&&<label>{tr("하루 공부 시간(분)")}<input type="number" min="1" max="1440" required value={exam.minutes} onChange={event=>change({...exam,minutes:event.target.value})}/></label>}
    </div>
    <div className="study-weekdays" role="group" aria-label={tr("교재 공부 요일")}>{[1,2,3,4,5,6,0].map((day,index)=>
      <label key={day}><input type="checkbox" checked={exam.weekdays.includes(day)}
        onChange={event=>change({...exam,weekdays:event.target.checked?[...exam.weekdays,day]:exam.weekdays.filter(value=>value!==day)})}/>{labels[index]}</label>)}</div>
  </>;
}
