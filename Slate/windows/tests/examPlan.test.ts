import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyStudyExchange,studyExchange} from '../src/studyExchange';
import {chooseDailyBook,examChanges,examPreviewRows,newExamEntry,newExamStep,normalizeStudyChanges,patchStudySlot,
  previewExam,previewStageAssignment,stageAssignmentChanges,studyDetails,studyProjections,type DailyBook,type ExamDraft} from '../src/examPlan';
import {regularData} from '../src/routines';
import {savedStudyPlans} from '../src/studyPlan';
import {parseTaskNotes} from '../src/subtasks';
import type {Change,Snapshot,Task} from '../src/types';

const createdAt='2026-11-30T00:00:00.000Z';
const base={createdAt,updatedAt:createdAt,deletedAt:null,sortKey:'1'};
const empty:Snapshot={
  categories:[{...base,id:'inbox',name:'수집함'},{...base,id:'school',name:'시험'}],
  sections:[{...base,id:'english',categoryId:'school',name:'영어'}],tasks:[],
};
const exam:ExamDraft={id:'exam',name:'TOEFL',startDay:'2026-11-30',day:'2026-12-03',weekdays:[1,3],
  time:'19:00',minutes:'60',categoryId:'school',sectionId:'english'};
const bookEntry=(title:string,labels:string[],last='')=>({...newExamEntry(exam,false),title,last,steps:labels.map(label=>newExamStep(label))});
function apply(snapshot:Snapshot,changes:Change[]):Snapshot {
  const next=structuredClone(snapshot);
  for(const {entity,value} of changes){
    const rows=next[entity] as (typeof value)[];
    const index=rows.findIndex(row=>row.id===value.id);
    if(index<0)rows.push(value);else rows[index]=value;
  }
  return next;
}

test('separate study fields save six canonical stage tasks, three daily occurrences and one exam',()=>{
  const entries=[
    bookEntry('A교재',['1회독 풀이','영어 문장 낭독','오답 문제 체크'],'2'),
    bookEntry('B교재 (개정판)',['풀이','낭독, 듣기','오답'],'2'),
    {...newExamEntry(exam,true),title:'GPT 영어 문장'},
  ];
  const preview=previewExam(exam,entries,[]);
  const rows=examPreviewRows(preview);
  assert.deepEqual(rows.filter(row=>row.chapters==='CH 1').map(row=>row.day),Array(6).fill('2026-11-30'));
  assert.deepEqual(rows.filter(row=>row.chapters==='CH 2').map(row=>row.day),Array(6).fill('2026-12-02'));
  const repeat=rows.filter(row=>row.title==='GPT 영어 문장');
  assert.equal(rows.filter(row=>row.title==='B교재 (개정판) · 낭독, 듣기').length,2);
  assert.deepEqual(repeat.map(row=>row.day),['2026-11-30','2026-12-01','2026-12-02']);
  for(const row of rows)assert(row.start!>=1140&&row.end!<=1200);
  const data=apply(empty,examChanges(empty,preview));
  assert.equal(regularData(data).tasks.length,10);
  assert.equal(data.tasks.filter(task=>task.ddayEnabled).length,1);
  assert.equal(savedStudyPlans(data,regularData(data))[0].sessions.length,9);
  assert.deepEqual(examChanges(data,preview),[]);
  const more=previewExam(exam,[bookEntry('추가 교재',['복습'])],[]);
  const extended=apply(data,examChanges(data,more));
  assert.deepEqual(extended.tasks.find(row=>row.id===exam.id),data.tasks.find(row=>row.id===exam.id));
  assert.equal(savedStudyPlans(extended,regularData(extended))[0].sessions.length,10);
  assert.equal(examChanges(extended,more).length,0);
});

test('editing a timetable block writes the parent checklist or the date assignment',()=>{
  const preview=previewExam(exam,[bookEntry('A교재',['풀이'],'2')],[]);
  const data=apply(empty,examChanges(empty,preview));
  const visible=regularData(data);
  const stage=visible.tasks.find(task=>task.id===preview.tasks[0].id)!;
  const [first,second]=[...studyProjections(data,visible.tasks).values()];
  assert.deepEqual(parseTaskNotes(first.task.notes).subtasks.map(item=>item.title),['CH 1']);
  const checked=apply(data,normalizeStudyChanges(data,patchStudySlot(data,first.task.id,{completedAt:createdAt,title:'풀이 수정'})));
  const parent=checked.tasks.find(task=>task.id===stage.id)!;
  assert.equal(parent.title,'풀이 수정');
  assert.deepEqual(parseTaskNotes(parent.notes).subtasks.map(item=>item.completed),[true,false]);
  assert.equal(parent.completedAt,null);
  const next=apply(checked,patchStudySlot(checked,second.task.id,{scheduledDate:'2026-12-01'}));
  const slots=studyProjections(next,regularData(next).tasks);
  assert.equal(slots.get(second.task.id)!.task.scheduledDate,'2026-12-01');
  assert.equal(slots.get(first.task.id)!.task.title,'풀이 수정');
  assert.equal(next.tasks.some(task=>task.id===first.task.id),false);
});

test('linked chapters import progress and each app reconciles only the referenced cell',()=>{
  const book:DailyBook={id:'book',title:'A교재',
    steps:[{id:'solve',title:'문제풀이'},{id:'speak',title:'문장 스피킹'},{id:'review',title:'오답 분석'}],
    chapters:[{id:'one',title:'CH 1'},{id:'two',title:'CH 2'}],
    states:{'one:solve':{status:'skipped',at:createdAt}}};
  const entries=[chooseDailyBook(bookEntry('A교재',['1회독 풀이','영어 문장 낭독','오답 문제 체크']),book)];
  const preview=previewExam(exam,entries,[book]);
  const data=apply(empty,examChanges(empty,preview));
  assert.equal(examPreviewRows(preview).filter(row=>row.chapters==='CH 1').length,2);
  const sent=studyExchange(data);
  const cell=sent.cells.find(row=>row.chapter==='one'&&row.step==='speak')!;
  const remote={cells:[{...cell,check:{status:'done' as const,at:createdAt}}],repeats:[],missing:false};
  const edits=applyStudyExchange(data,sent,remote);
  assert.equal(edits.length,1);
  const stored=apply(data,normalizeStudyChanges(data,edits));
  const stage=stored.tasks.find(task=>task.id===cell.task)!;
  assert.deepEqual(parseTaskNotes(stage.notes).subtasks.map(item=>item.completed),[true,false]);
  assert.equal(studyExchange(stored).cells.find(row=>row.chapter==='one'&&row.step==='solve')!.check.status,'skipped');
  const stale=applyStudyExchange(stored,sent,{...remote,cells:[{...cell,check:{status:'pending',at:'2026-12-02T00:00:00.000Z'}}]});
  assert.deepEqual(stale,[]);
});

test('a stage can start without a range and acquire dates later without replacement',()=>{
  const preview=previewExam(exam,[bookEntry('A교재',['풀이'])],[]);
  const data=apply(empty,examChanges(empty,preview));
  const stage=data.tasks.find(task=>task.id===preview.tasks[0].id) as Task;
  const assignment=previewStageAssignment(stage,studyDetails(data).get(stage.id)!,exam,'','2');
  const changed=apply(data,normalizeStudyChanges(data,stageAssignmentChanges(data,assignment)));
  assert.equal(studyProjections(changed,regularData(changed).tasks).size,2);
  assert.deepEqual(stageAssignmentChanges(changed,assignment),[]);
});

test('a manual book without study steps keeps one checklist and the same task when previewed again',()=>{
  const entry={...bookEntry('독해',[],'7'),first:'5'};
  const preview=previewExam(exam,[entry],[]);
  const [task]=preview.tasks;
  assert.equal(preview.tasks.length,1);
  assert.equal(task.title,'독해');
  assert.deepEqual(examPreviewRows(preview).map(row=>row.chapters),['CH 5, CH 6','CH 7']);
  const saved=apply(empty,examChanges(empty,preview));
  assert.deepEqual(parseTaskNotes(saved.tasks.find(row=>row.id===task.id)!.notes).subtasks.map(row=>row.id),['chapter_5','chapter_6','chapter_7']);
  assert.deepEqual(examChanges(saved,previewExam(exam,[entry],[])),[]);
});

test('daily-only plans create independent tasks over weekends regardless of book weekdays',()=>{
  const dates=['2026-12-04','2026-12-05','2026-12-06'];
  const dailyExam={...exam,startDay:dates[0],day:'2026-12-07',weekdays:[]};
  const entries=['낭독','복습'].map(title=>({...newExamEntry(dailyExam,true),title}));
  const preview=previewExam(dailyExam,entries,[]);
  for(const entry of entries){
    assert.deepEqual(preview.tasks.filter(task=>task.title===entry.title).map(task=>task.day),dates);
  }
  const saved=apply(empty,examChanges(empty,preview));
  const tasks=savedStudyPlans(saved,regularData(saved))[0].sessions;
  assert.equal(new Set(tasks.map(task=>task.id)).size,6);
  const checked=apply(saved,normalizeStudyChanges(saved,[{entity:'tasks',value:{...tasks[0],completedAt:createdAt}}]));
  assert.deepEqual(savedStudyPlans(checked,regularData(checked))[0].sessions.filter(task=>task.completedAt).map(task=>task.id),[tasks[0].id]);
});
