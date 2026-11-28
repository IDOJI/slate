import {useEffect,useRef,useState,type FormEvent} from 'react';
import {bridge} from './bridge';
import {dateKey} from './domain';
import {chooseDailyBook,examPreviewRows,parseExamEntries,previewExam,previewStageAssignment,validateExamDestination,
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
    <label>{tr("프로젝트")}<select value={value.categoryId} onChange={event=>change({categoryId:event.target.value,sectionId:null})}>
      {studyProjects(categories).map(project=><option key={project.id} value={project.id}>{project.id==='inbox'?tr('수집함'):project.name}</option>)}
    </select></label>
    <label>{tr("그룹")}<select value={value.sectionId??''} onChange={event=>change({...value,sectionId:event.target.value||null})}>
      <option value="">{tr("그룹 없음")}</option>
      {groups.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
    </select></label>
  </>;
}

function MaterialPicker({value,change}:{value:string;change:(value:string)=>void}) {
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
  const [selected,setSelected]=useState<DailyMaterial|null>(null);
  return <div className="exam-material-picker">
    {value&&selected ? <div className="study-inline"><span>{selected.title}</span><button type="button" className="text-button" onClick={()=>{change('');setSelected(null);setQuery('');}}>{tr("연결 해제")}</button></div> :
      <label>{tr("Daily Study 영어 자료")}<input value={query} onChange={event=>setQuery(event.target.value)} placeholder={tr("기존 자료 제목으로 검색")} maxLength={150}/></label>}
    {!value&&results.length>0&&<ul>{results.map(item=><li key={item.id}><button type="button" className="text-button" onClick={()=>{change(item.id);setSelected(item);}}>{item.title}</button></li>)}</ul>}
    {!value&&issue&&<small role="status">{tr(issue)}</small>}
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
  const [source,setSource]=useState('');
  const [entries,setEntries]=useState<ExamEntry[]|null>(null);
  const [books,setBooks]=useState<DailyBook[]>([]);
  const [catalogIssue,setCatalogIssue]=useState('');
  const [preview,setPreview]=useState<ExamPreview|null>(null);
  const [issue,setIssue]=useState('');
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  const focus=useRef<HTMLElement|null>(null);
  const initial=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{initial.current?.focus();},[]);
  useEffect(()=>{if(entries)focus.current?.focus();},[!!entries,!!preview]);
  useEffect(()=>{
    if(!canLink)return;
    let active=true;
    void bridge<DailyBook[]>('study.catalog').then(value=>{if(active)setBooks(value);})
      .catch(()=>{if(active)setCatalogIssue('Daily Study를 연결하려면 두 Mac 앱을 업데이트해 주세요.');});
    return()=>{active=false;};
  },[canLink]);

  function patchEntry(id:string,update:(entry:ExamEntry)=>ExamEntry) {
    setEntries(current=>current?.map(item=>item.id===id?update(item):item)??null);
    setIssue('');
  }

  function parse(event:FormEvent) {
    event.preventDefault();
    try{
      if(!exam.name.trim()||!exam.day||!validateExamDestination(exam,categories,sections))throw Error('시험 이름·시험일·프로젝트를 확인해 주세요.');
      const parsed=parseExamEntries(source,exam);
      if(!parsed.length)throw Error('공부 항목을 하나 이상 입력해 주세요.');
      setEntries(parsed.map(entry=>{
        const book=books.find(book=>book.title.trim()===entry.title.trim().replace(/\s+완료$/u,''));
        return !entry.repeat&&book?chooseDailyBook(entry,book):entry;
      }));
      setIssue('');
    }catch(error){setIssue(String((error as Error).message));}
  }

  function schedule(event:FormEvent) {
    event.preventDefault();
    try{
      if(exam.startDay<dateKey())throw Error('시작일을 오늘 이후로 정해 주세요.');
      if(!entries?.every(entry=>validateExamDestination(entry,categories,sections)))throw Error('선택한 프로젝트·그룹을 확인해 주세요.');
      setPreview(previewExam(exam,entries,books));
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
      <h3 ref={node=>{focus.current=node;}} tabIndex={-1}>{tr("날짜별 미리보기")}</h3>
      <div className="study-preview-scroll" tabIndex={0} aria-label={tr("날짜별 분량")}>
        <table><thead><tr><th>{tr("날짜")}</th><th>{tr("시간")}</th><th>{tr("공부할 일")}</th><th>{tr("챕터")}</th></tr></thead>
          <tbody>{examPreviewRows(preview).map(row=><tr key={row.id}>
            <td>{row.day??tr('미배정')}</td><td>{row.start===null||row.end===null?'—':minuteLabel(row.start)+'–'+minuteLabel(row.end)}</td>
            <td>{row.title}</td><td>{row.chapters||'—'}</td>
          </tr>)}</tbody></table>
      </div>
      {error}
      <div className="button-row"><button type="button" disabled={busy} onClick={()=>{setPreview(null);setIssue('');}}>{tr("분량 수정")}</button><button type="button" className="primary" disabled={busy} onClick={()=>void save()}>{tr("한 번에 저장")}</button></div>
    </section> : entries ? <form onSubmit={schedule}>
      <h3 ref={node=>{focus.current=node;}} tabIndex={-1}>{tr("공부할 내용")}</h3>
      <div className="exam-entry-list">
        {entries.map((entry,index)=>{
          const update=(patch:Partial<ExamEntry>)=>patchEntry(entry.id,value=>({...value,...patch}));
          const book=books.find(book=>book.id===entry.book);
          return <fieldset className="study-subject" key={entry.id}>
            <legend>{entry.repeat?tr('매일 반복'):tr('교재')} {index+1}</legend>
            <div className="exam-entry-heading"><label>{tr("이름")}<input value={entry.title} required maxLength={350} onChange={event=>update({title:event.target.value})}/></label>
              <button type="button" className="text-button" onClick={()=>setEntries(current=>current!.filter(value=>value.id!==entry.id))}>{tr("제거")}</button></div>
            {entry.repeat ? canLink&&!catalogIssue&&<MaterialPicker key={entry.id} value={entry.material} change={material=>update({material})}/> : <>
              {books.length>0&&<label>{tr("Daily Study 교재")}<select value={entry.book} onChange={event=>patchEntry(entry.id,current=>chooseDailyBook(current,books.find(book=>book.id===event.target.value)))}>
                <option value="">{tr("직접 입력")}</option>{books.map(book=><option key={book.id} value={book.id}>{book.title}</option>)}
              </select></label>}
              {book?<small>{tr("{0}개 챕터",book.chapters.length)}</small>:<div className="study-inline">
                <label>{tr("첫 챕터")}<input type="number" min="1" value={entry.first} placeholder="1" onChange={event=>update({first:event.target.value})}/></label>
                <label>{tr("마지막 챕터")}<input type="number" min="1" value={entry.last} placeholder={tr("선택")} onChange={event=>update({last:event.target.value})}/></label>
              </div>}
              <ul className="exam-step-list">{entry.steps.map((step,index)=><li key={step.id}>
                <input aria-label={tr('공부 단계 {0}',index+1)} value={step.title} required maxLength={140} onChange={event=>update({steps:entry.steps.map(value=>value.id===step.id?{...value,title:event.target.value}:value)})}/>
                {book&&<select aria-label={tr('Daily Study 단계 {0}',index+1)} required value={step.step} onChange={event=>update({steps:entry.steps.map(value=>value.id===step.id?{...value,step:event.target.value}:value)})}>
                  <option value="">{tr("연결할 단계")}</option>{book.steps.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
                </select>}
                <button type="button" className="text-button" aria-label={tr('공부 단계 {0} 제거',index+1)} onClick={()=>update({steps:entry.steps.filter(value=>value.id!==step.id)})}>×</button>
              </li>)}</ul>
              <button type="button" className="text-button" onClick={()=>patchEntry(entry.id,value=>({...value,steps:[...value.steps,{id:'study_stage_'+crypto.randomUUID(),title:'',step:''}]}))}>{tr("+ 공부 단계")}</button>
            </>}
            <details><summary>{studyDestination(entry.categoryId,entry.sectionId,categories,sections)}</summary><div className="study-inline">
              <DestinationFields {...destinationFields} value={entry} change={update}/>
            </div></details>
          </fieldset>;
        })}
      </div>
      {catalogIssue&&<p className="study-plan-note">{tr(catalogIssue)}</p>}
      <details className="exam-options"><summary>{tr("공부 요일·시간")}</summary>
        <ScheduleFields exam={exam} change={setExam}/>
      </details>
      {error}
      <div className="button-row"><button type="button" onClick={()=>{setEntries(null);setIssue('');}}>{tr("입력으로 돌아가기")}</button><button className="primary">{tr("날짜별 미리보기")}</button></div>
    </form> : <form onSubmit={parse}>
      <div className="study-inline">
        <label>{tr("시험 이름")}<input value={exam.name} maxLength={450} required readOnly={!!plan} onChange={event=>setExam({...exam,name:event.target.value})}/></label>
        <label>{tr("시험일")}<input type="date" min={exam.startDay} value={exam.day} required readOnly={!!plan} onChange={event=>setExam({...exam,day:event.target.value})}/></label>
      </div>
      {!plan&&<div className="study-inline"><DestinationFields {...destinationFields} value={exam} change={destination=>setExam({...exam,...destination})}/></div>}
      <label className="exam-input">{tr("공부할 내용")}<textarea ref={initial} rows={5} maxLength={12000} value={source} required onChange={event=>setSource(event.target.value)}
        placeholder={tr('A교재 완료(1회독 풀이, 영어 문장 낭독, 오답 문제 체크)\nB교재 완료(1회독 풀이, 영어 문장 낭독, 오답 문제 체크)\nGPT 영어 문장 매일 반복')}/></label>
      {error}
      <div className="button-row">{!plan&&<button type="button" className="text-button" onClick={onLegacy}>{tr("쪽·문제·단원 나누기")}</button>}<button className="primary">{tr("공부 항목 확인")}</button></div>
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
