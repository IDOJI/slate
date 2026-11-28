import {prependTasks} from './domain';
import {workspaceData} from './projectLifecycle';
import {HISTORY_CATEGORY,historyStoreChange} from './projectHistory';
import {regularData} from './routines';
import {formatTaskNotes,parseTaskNotes,type StudyCheck,type Subtask} from './subtasks';
import {studyGroups,studyProjects} from './studyPlan';
import {validTimeRange} from './timetable';
import type {Category,Change,Section,Snapshot,Task} from './types';

export type StudyDestination = {categoryId:string;sectionId:string|null};
export type StudyLink = {book:string;step:string};
export type StudySlot = {id:string;day:string|null;start:number|null;end:number|null;items:string[]};
export type StudyDetail = {stage?:StudyLink;slots?:StudySlot[];material?:string};
export type DailyBook = {
  id:string;title:string;
  steps:{id:string;title:string}[];chapters:{id:string;title:string}[];
  states:Record<string,StudyCheck>;
};
export type DailyMaterial = {id:string;title:string};
export type ExamEntry = StudyDestination & {
  id:string;title:string;repeat:boolean;steps:{id:string;title:string;step:string}[];
  book:string;material:string;first:string;last:string;
};
export type ExamDraft = StudyDestination & {
  id:string;name:string;day:string;startDay:string;weekdays:number[];time:string;minutes:string;
};
export type ExamTaskDraft = StudyDestination & {
  id:string;title:string;day:string|null;start:number|null;end:number|null;items:Subtask[];detail:StudyDetail;
};
export type ExamPreview = {exam:ExamDraft;tasks:ExamTaskDraft[]};
const dayMs=86_400_000;
const epoch='1970-01-01T00:00:00.000Z';
const detailPrefix='slate_study_detail_';
const examPrefix='slate_study_plan_';
const slotPrefix='study_slot_';
const stagePrefix='study_stage_';
const repeatPrefix='study_repeat_';
const dailyEnding=/(?:\s*매일(?:\s+반복)?|\s+every\s+day|\s+daily|\s*毎日(?:繰り返す)?|\s*每天(?:重复)?)$/iu;

export function parseExamEntries(source:string,destination:StudyDestination):ExamEntry[] {
  return source.split(/\r?\n/).flatMap(raw=>{
    const line=raw.trim().replace(/^(?:\d+\s*[.)、]\s*|[-*•]\s+)/u,'');
    if(!line)return [];
    const match=/^(.*?)\s*[（(]([^（）()]*)[）)]$/u.exec(line);
    const text=(match?.[1]??line).trim();
    const repeat=!match&&dailyEnding.test(text);
    const title=repeat?text.replace(dailyEnding,'').trim():text;
    if(!title)throw Error('공부 항목 이름을 입력해 주세요.');
    const labels=(match?.[2]??(!repeat?'공부':'' )).split(/[,，、]/u).map(value=>value.trim()).filter(Boolean);
    if(!repeat&&!labels.length)throw Error('괄호 안에 공부 단계를 입력해 주세요.');
    return [{...destination,id:crypto.randomUUID(),title,repeat,steps:labels.map(title=>({id:stagePrefix+crypto.randomUUID(),title,step:''})),book:'',material:'',first:'',last:''}];
  });
}

export function chooseDailyBook(entry:ExamEntry,book?:DailyBook):ExamEntry {
  if(!book)return {...entry,book:'',steps:entry.steps.map(step=>({...step,step:''}))};
  if(entry.steps.length===1&&entry.steps[0].title==='공부'){
    return {...entry,book:book.id,steps:book.steps.map(step=>({id:stagePrefix+crypto.randomUUID(),title:step.title,step:step.id}))};
  }
  const key=(text:string)=>text.normalize('NFKC').toLocaleLowerCase().replace(/\s+/gu,'');
  const aliases=[/오답/u,/낭독|스피킹/u,/풀이|풀기/u];
  return {...entry,book:book.id,first:'',last:'',steps:entry.steps.map(step=>{
    const exact=book.steps.find(row=>key(row.title)===key(step.title));
    const pattern=aliases.find(value=>value.test(step.title));
    const matches=pattern?book.steps.filter(row=>pattern.test(row.title)&&(!/유사/u.test(row.title)||/유사/u.test(step.title))):[];
    return {...step,step:exact?.id??(matches.length===1?matches[0].id:'')};
  })};
}

function datesFor(exam:ExamDraft) {
  const start=Date.parse(exam.startDay+'T00:00:00Z');
  const end=Date.parse(exam.day+'T00:00:00Z');
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||
    new Date(start).toISOString().slice(0,10)!==exam.startDay||new Date(end).toISOString().slice(0,10)!==exam.day){
    throw Error('시험일은 시작일보다 뒤로 정해 주세요.');
  }
  if(end-start>dayMs*3660)throw Error('시험일까지의 기간을 10년 이내로 정해 주세요.');
  const days:string[]=[];
  for(let cursor=start;cursor<end;cursor+=dayMs)days.push(new Date(cursor).toISOString().slice(0,10));
  return days;
}

function ranges<T>(items:T[],days:string[]) {
  const count=Math.min(items.length,days.length);
  const size=Math.floor(items.length/count);
  let cursor=0;
  return days.slice(0,count).map((day,index)=>{
    const end=cursor+size+Number(index<items.length%count);
    const part=items.slice(cursor,end);
    cursor=end;
    return {day,part};
  });
}

function manualChapters(firstText:string,lastText:string) {
  if(!firstText&&!lastText)return [];
  const first=Number(firstText||'1'),last=Number(lastText);
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<1||last<first||last-first>=300){
    throw Error('챕터 범위를 확인해 주세요. 한 교재에 최대 300개를 배정할 수 있습니다.');
  }
  return Array.from({length:last-first+1},(_,index)=>({id:'chapter_'+(first+index),title:'CH '+(first+index)}));
}

function examTime(exam:ExamDraft) {
  if(!exam.time)return {start:null,length:0};
  const [hour,minute]=exam.time.split(':').map(Number);
  const start=hour*60+minute,length=Number(exam.minutes);
  if(!/^\d\d:\d\d$/.test(exam.time)||minute>59||!validTimeRange(start,start+length))throw Error('시작 시각과 하루 공부 시간을 확인해 주세요.');
  return {start,length};
}

export function previewExam(exam:ExamDraft,entries:ExamEntry[],books:DailyBook[]):ExamPreview {
  if(!exam.name.trim()||exam.name.trim().length>450)throw Error('시험 이름을 입력해 주세요.');
  if(!entries.length)throw Error('공부 항목을 하나 이상 입력해 주세요.');
  const days=datesFor(exam);
  const studyDays=days.filter(day=>exam.weekdays.includes(new Date(day+'T00:00:00Z').getUTCDay()));
  const {start,length}=examTime(exam);

  const tasks:ExamTaskDraft[]=[];
  const slots=new Map<string,StudySlot[]>();
  const schedule=(day:string,items:string[])=>{
    const slot:StudySlot={id:slotPrefix+crypto.randomUUID(),day,start:null,end:null,items};
    const blocks=slots.get(day)??[];
    blocks.push(slot);slots.set(day,blocks);
    return slot;
  };
  const repeats:{task:ExamTaskDraft;slot:StudySlot}[]=[];
  const linked=new Set<string>();
  for(const entry of entries){
    const destination={categoryId:entry.categoryId,sectionId:entry.sectionId};
    if(!entry.title.trim()||entry.title.length>350)throw Error('공부 항목 이름을 확인해 주세요.');
    if(entry.repeat){
      for(const day of days){
        const slot=schedule(day,[]);
        const task={...destination,id:repeatPrefix+entry.id+'_'+day,title:entry.title,day,start:null,end:null,items:[],detail:{material:entry.material}};
        repeats.push({task,slot});tasks.push(task);
      }
      continue;
    }
    const book=books.find(book=>book.id===entry.book);
    if(entry.book&&!book)throw Error('연결한 Daily Study 교재를 다시 선택해 주세요.');
    const chapters=book?.chapters??manualChapters(entry.first,entry.last);
    if(!entry.steps.length||entry.steps.some(step=>!step.title.trim()||step.title.length>140))throw Error('공부 단계의 이름을 확인해 주세요.');
    const normalizedTitle=entry.title.trim().replace(/\s+완료$/u,'');
    const stages=entry.steps.map(step=>{
      if(book&&(!book.steps.some(row=>row.id===step.step)||linked.has(book.id+'/'+step.step)))throw Error('Daily Study의 공부 단계를 항목마다 하나씩 지정해 주세요.');
      if(book)linked.add(book.id+'/'+step.step);
      const items=chapters.map(chapter=>{
        const studyCheck=book?(book.states[chapter.id+':'+step.step]??{status:'pending',at:epoch} as const):undefined;
        return {id:chapter.id,title:chapter.title,completed:!!studyCheck&&studyCheck.status!=='pending',...(studyCheck?{studyCheck}:{})};
      });
      const task:ExamTaskDraft={...destination,id:step.id,title:normalizedTitle+' · '+step.title.trim(),day:null,start:null,end:null,items,
        detail:{...(book?{stage:{book:book.id,step:step.step}}:{}),slots:[]}};
      tasks.push(task);
      return task;
    });
    // Assign the chapter once for the whole book, then keep its pending steps together.
    const pending=chapters.filter((_,index)=>stages.some(task=>!task.items[index].completed));
    if(pending.length&&!studyDays.length)throw Error('시험 전 공부할 요일을 하나 이상 선택해 주세요.');
    for(const {day,part} of ranges(pending,studyDays)){
      for(const task of stages){
        const items=part.flatMap(chapter=>task.items.some(item=>item.id===chapter.id&&!item.completed)?[chapter.id]:[]);
        if(items.length)task.detail.slots!.push(schedule(day,items));
      }
    }
  }
  if(tasks.length*2+2>5000)throw Error('한 번에 저장할 수 있는 항목 수를 초과했습니다. 공부 항목을 나눠 저장해 주세요.');
  if(start!==null)for(const blocks of slots.values()){
    if(blocks.length>length)throw Error('하루 공부 시간을 늘리거나 시작 시각을 비워 주세요.');
    blocks.forEach((slot,index)=>{
      slot.start=start+Math.floor(length*index/blocks.length);
      slot.end=start+Math.floor(length*(index+1)/blocks.length);
    });
  }
  for(const {task,slot} of repeats){task.start=slot.start;task.end=slot.end;}
  return {exam,tasks};
}

export function examPreviewRows(preview:ExamPreview) {
  return preview.tasks.flatMap(task=>{
    const slots=task.detail.slots??[{id:task.id,day:task.day,start:task.start,end:task.end,items:[]}];
    if(!slots.length)return [{id:task.id,day:null,start:null,end:null,items:[],title:task.title,chapters:''}];
    return slots.map(slot=>({...slot,title:task.title,chapters:task.items.filter(item=>slot.items.includes(item.id)).map(item=>item.title).join(', ')}));
  }).sort((a,b)=>(a.day??'9999').localeCompare(b.day??'9999')||(a.start??0)-(b.start??0));
}

function studyRecord(id:string,title:string,notes:object,now:string,previous?:Task):Task {
  return {id,title,notes:JSON.stringify(notes),categoryId:HISTORY_CATEGORY,sectionId:null,
    sortKey:previous?.sortKey??String(Date.parse(now)).padStart(30,'0'),createdAt:previous?.createdAt??now,updatedAt:now,
    deletedAt:null,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null,deadlineDate:null,ddayEnabled:false,completedAt:null};
}

export function examChanges(stored:Snapshot,preview:ExamPreview):Change[] {
  const {exam,tasks}=preview;
  const visible=workspaceData(regularData(stored));
  const rows=new Map(stored.tasks.map(task=>[task.id,task]));
  const examRow=rows.get(exam.id);
  const record=rows.get(examPrefix+exam.id);
  if(examRow?.deletedAt||record?.deletedAt)throw Error('시험이 휴지통으로 이동했습니다.');
  if(examRow&&examRow.deadlineDate!==exam.day)throw Error('시험일이 변경되었습니다. 날짜별 분량을 다시 확인해 주세요.');
  const existingIds:string[]=record?JSON.parse(record.notes).sessionIds:[];
  const fresh=tasks.filter(task=>!rows.has(task.id));
  if(examRow&&!fresh.length)return [];
  const liveDetail=studyDetails(stored);
  const existingForExam=new Set(existingIds);
  const linkedSteps=new Set([...liveDetail].flatMap(([id,detail])=>
    detail.stage&&existingForExam.has(id)&&rows.get(id)?.deletedAt===null?[detail.stage.book+'/'+detail.stage.step]:[]));
  if(fresh.some(task=>task.detail.stage&&linkedSteps.has(task.detail.stage.book+'/'+task.detail.stage.step))){
    throw Error('이 시험에 이미 연결된 교재 단계입니다.');
  }
  const now=new Date().toISOString();
  const destinations=new Map<string,{target:StudyDestination;drafts:Parameters<typeof prependTasks>[3]}>();
  const changes:Change[]=[];
  const add=(target:StudyDestination,draft:Parameters<typeof prependTasks>[3][number])=>{
    if(!studyProjects(visible.categories).some(project=>project.id===target.categoryId)||
      target.sectionId&&!studyGroups(visible.sections,target.categoryId).some(section=>section.id===target.sectionId))throw Error('선택한 프로젝트·그룹을 다시 확인해 주세요.');
    const key=target.categoryId+'/'+(target.sectionId??'');
    const group=destinations.get(key)??{target,drafts:[]};
    group.drafts.push(draft);destinations.set(key,group);
  };
  if(!examRow)add(exam,{id:exam.id,title:exam.name.trim(),deadlineDate:exam.day,ddayEnabled:true,scheduledDate:null,scheduledStartMinute:null,scheduledEndMinute:null});
  const details=new Map(fresh.map(task=>[task.id,task]));
  for(const task of fresh){
    add(task,{id:task.id,title:task.title,scheduledDate:task.day,scheduledStartMinute:task.start,scheduledEndMinute:task.end});
    changes.push({entity:'tasks',value:studyRecord(detailPrefix+task.id,task.title,task.detail,now)});
  }
  changes.push(...historyStoreChange(stored.categories.find(category=>category.id===HISTORY_CATEGORY),now));
  changes.push({entity:'tasks',value:studyRecord(examPrefix+exam.id,record?.title??exam.name.trim(),
    {kind:'slate-study-plan',version:1,examId:exam.id,sessionIds:[...existingIds,...fresh.map(task=>task.id)]},now,record)});
  for(const {target,drafts} of destinations.values()){
    changes.push(...prependTasks(visible,target.categoryId,target.sectionId,drafts).map(change=>{
      const task=details.get(change.value.id);
      if(!task)return change;
      const notes=formatTaskNotes({memo:'',subtasks:task.items});
      const completedAt=task.items.length&&task.items.every(item=>item.completed)?now:null;
      return {...change,value:{...change.value,notes,completedAt}};
    }));
  }
  if(changes.length>4990)throw Error('한 번에 저장할 수 있는 항목 수를 초과했습니다.');
  return changes;
}

export function studyDetails(data:Snapshot):Map<string,StudyDetail> {
  const result=new Map<string,StudyDetail>();
  for(const row of data.tasks){
    if(row.deletedAt||row.categoryId!==HISTORY_CATEGORY||!row.id.startsWith(detailPrefix))continue;
    try{
      const detail:StudyDetail=JSON.parse(row.notes);
      if(detail&&(!detail.slots||Array.isArray(detail.slots)&&detail.slots.every(slot=>
        typeof slot.id==='string'&&slot.id.startsWith(slotPrefix)&&Array.isArray(slot.items))))result.set(row.id.slice(detailPrefix.length),detail);
    }catch{}
  }
  return result;
}

export type StudyProjection = {task:Task;parent:Task;slot:StudySlot};
export function studyProjections(data:Snapshot,visible:Task[],details=studyDetails(data)) {
  const result=new Map<string,StudyProjection>();
  for(const parent of visible){
    if(parent.deletedAt)continue;
    const slots=details.get(parent.id)?.slots;
    if(!slots?.length)continue;
    const notes=parseTaskNotes(parent.notes);
    for(const slot of slots){
      const subtasks=notes.subtasks.filter(item=>slot.items.includes(item.id));
      if(!subtasks.length)continue;
      const task={...parent,id:slot.id,notes:formatTaskNotes({...notes,subtasks}),
        scheduledDate:slot.day,scheduledStartMinute:slot.start,scheduledEndMinute:slot.end,
        completedAt:subtasks.every(item=>item.completed)?parent.completedAt??parent.updatedAt:null};
      result.set(slot.id,{task,parent,slot});
    }
  }
  return result;
}

export function isStudySlot(id:string) {return id.startsWith(slotPrefix);}
export function isStudyStage(id:string) {return id.startsWith(stagePrefix);}
export function isStudyRepeat(id:string) {return id.startsWith(repeatPrefix);}

export type StageAssignment = {task:Task;items:Subtask[];slots:StudySlot[]};

export function previewStageAssignment(task:Task,detail:StudyDetail,exam:ExamDraft,first:string,last:string):StageAssignment {
  const {subtasks}=parseTaskNotes(task.notes);
  const assigned=new Set(detail.slots?.filter(slot=>slot.day).flatMap(slot=>slot.items));
  const generated=manualChapters(first,last).filter(item=>!subtasks.some(row=>row.id===item.id||row.title===item.title)).map(item=>({...item,completed:false}));
  const items=[...subtasks,...generated];
  const slots:StudySlot[]=[];
  const pending=items.filter(item=>!item.completed&&!assigned.has(item.id));
  if(!pending.length)throw Error('새로 배정할 챕터를 입력해 주세요.');
  const dates=datesFor(exam).filter(day=>exam.weekdays.includes(new Date(day+'T00:00:00Z').getUTCDay()));
  if(!dates.length)throw Error('시험 전 공부할 요일을 하나 이상 선택해 주세요.');
  const {start,length}=examTime(exam);
  for(const {day,part} of ranges(pending,dates)){
    slots.push({id:slotPrefix+crypto.randomUUID(),day,start,end:start===null?null:start+length,items:part.map(item=>item.id)});
  }
  return {task,items,slots};
}

export function stageAssignmentChanges(data:Snapshot,preview:StageAssignment):Change[] {
  const task=data.tasks.find(task=>task.id===preview.task.id&&!task.deletedAt);
  const record=data.tasks.find(task=>task.id===detailPrefix+preview.task.id&&!task.deletedAt);
  if(!task||!record)throw Error('공부할 일을 찾지 못했습니다.');
  const detail=studyDetails(data).get(task.id);
  if(!detail?.slots)throw Error('공부할 일을 찾지 못했습니다.');
  const known=new Set(detail.slots.map(slot=>slot.id));
  if(preview.slots.every(slot=>known.has(slot.id)))return [];
  if(task.notes!==preview.task.notes)throw Error('챕터가 변경되었습니다. 창을 다시 열어 분량을 확인해 주세요.');
  const assigned=new Set(detail.slots.filter(slot=>slot.day).flatMap(slot=>slot.items));
  const slots=preview.slots.filter(slot=>!known.has(slot.id));
  if(slots.some(slot=>slot.items.some(id=>assigned.has(id))))throw Error('이미 배정된 챕터가 있습니다. 창을 다시 열어 확인해 주세요.');
  const now=new Date().toISOString(),notes=parseTaskNotes(task.notes);
  return [
    {entity:'tasks',value:{...task,notes:formatTaskNotes({...notes,subtasks:preview.items}),updatedAt:now}},
    {entity:'tasks',value:{...record,notes:JSON.stringify({...detail,slots:[...detail.slots.filter(slot=>slot.day),...slots]}),updatedAt:now}},
  ];
}

export function patchStudySlot(data:Snapshot,id:string,patch:Partial<Task>,expectedNotes?:string,expectedOrganization?:StudyDestination):Change[] {
  const projection=studyProjections(data,data.tasks).get(id);
  if(!projection)return [];
  const {parent,slot,task}=projection;
  const now=new Date().toISOString();
  const record=data.tasks.find(row=>row.id===detailPrefix+parent.id)!;
  const detail:StudyDetail=JSON.parse(record.notes);
  const schedule={
    day:patch.scheduledDate===undefined?slot.day:patch.scheduledDate,
    start:patch.scheduledDate===null?null:patch.scheduledStartMinute===undefined?slot.start:patch.scheduledStartMinute,
    end:patch.scheduledDate===null?null:patch.scheduledEndMinute===undefined?slot.end:patch.scheduledEndMinute,
  };
  const {scheduledDate,scheduledStartMinute,scheduledEndMinute,notes,completedAt,...shared}=patch;
  if(expectedNotes!==undefined&&expectedNotes!==task.notes)throw Error('하위 할 일이 변경되었습니다. 다시 확인해 주세요.');
  if(expectedOrganization&&(parent.categoryId!==expectedOrganization.categoryId||parent.sectionId!==expectedOrganization.sectionId))throw Error('할 일의 소속이 변경되었습니다.');
  const base=parseTaskNotes(parent.notes);
  let nextNotes=parent.notes;
  let nextIds=slot.items;
  if(notes!==undefined){
    const edit=parseTaskNotes(notes);
    const assigned=new Set(slot.items);
    const finalItem=base.subtasks.filter(item=>assigned.has(item.id)).at(-1);
    const edited=[...edit.subtasks];
    const merged=base.subtasks.flatMap(item=>{
      if(!assigned.has(item.id))return [item];
      if(item===finalItem)return edited;
      return edited.splice(0,1);
    });
    nextNotes=formatTaskNotes({...edit,subtasks:merged});
    const editedIds=new Set(edit.subtasks.map(item=>item.id));
    if(editedIds.size!==assigned.size||slot.items.some(id=>!editedIds.has(id)))nextIds=[...editedIds];
  }else if(completedAt!==undefined){
    nextNotes=formatTaskNotes({...base,subtasks:base.subtasks.map(item=>slot.items.includes(item.id)?{...item,completed:!!completedAt}:item)});
  }
  const changes:Change[]=[];
  if(Object.keys(shared).length||nextNotes!==parent.notes)changes.push({entity:'tasks',value:{...parent,...shared,notes:nextNotes,updatedAt:now}});
  if(schedule.day!==slot.day||schedule.start!==slot.start||schedule.end!==slot.end||nextIds!==slot.items){
    changes.push({entity:'tasks',value:{...record,updatedAt:now,notes:JSON.stringify({...detail,slots:detail.slots!.map(item=>item.id===id?{...item,...schedule,items:nextIds}:item)})}});
  }
  return changes;
}

export function validateExamDestination(target:StudyDestination,categories:Category[],sections:Section[]) {
  return studyProjects(categories).some(project=>project.id===target.categoryId)&&
    (!target.sectionId||studyGroups(sections,target.categoryId).some(section=>section.id===target.sectionId));
}

export function effectiveStudyCheck(check:StudyCheck|undefined,completed:boolean,fallback:string):StudyCheck {
  if(check&&Number.isFinite(Date.parse(check.at))&&(check.status!=='pending')===completed)return check;
  return {status:completed?'done':'pending',at:check?fallback:completed?fallback:epoch};
}

export function normalizeStudyChanges(data:Snapshot,changes:Change[]):Change[] {
  if(!changes.some(change=>change.entity==='tasks'&&(isStudyStage(change.value.id)||isStudyRepeat(change.value.id))))return changes;
  const previous=new Map(data.tasks.map(task=>[task.id,task]));
  return changes.map(change=>{
    if(change.entity!=='tasks')return change;
    const task=change.value as Task;
    const old=previous.get(task.id);
    if(!old||task.deletedAt||(!isStudyStage(task.id)&&!isStudyRepeat(task.id)))return change;
    const notes=parseTaskNotes(task.notes);
    const before=parseTaskNotes(old.notes);
    if(isStudyRepeat(task.id)){
      if(!!task.completedAt===!!old.completedAt)return change;
      notes.studyCheck=effectiveStudyCheck(notes.studyCheck,!!task.completedAt,task.updatedAt);
      return {...change,value:{...task,notes:formatTaskNotes(notes)}};
    }
    if(task.notes===old.notes&&!!task.completedAt===!!old.completedAt)return change;
    const oldItems=new Map(before.subtasks.map(item=>[item.id,item]));
    const wholeStage=!!task.completedAt!==!!old.completedAt&&task.notes===old.notes;
    notes.subtasks=notes.subtasks.map(item=>{
      const completed=wholeStage?!!task.completedAt:item.completed;
      const previousItem=oldItems.get(item.id);
      const studyCheck=item.studyCheck&&completed!==previousItem?.completed
        ?effectiveStudyCheck(item.studyCheck,completed,task.updatedAt):item.studyCheck;
      return {...item,completed,...(studyCheck?{studyCheck}:{})};
    });
    const complete=notes.subtasks.length?notes.subtasks.every(item=>item.completed):!!task.completedAt;
    return {...change,value:{...task,notes:formatTaskNotes(notes),completedAt:complete?task.completedAt??task.updatedAt:null}};
  });
}
