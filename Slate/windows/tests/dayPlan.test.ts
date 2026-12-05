import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dayPlanCandidates, dayPlanChanges, dayPlanDuration, remainingDayPlan, timetablePlanRows} from '../src/dayPlan';
import {HISTORY_CATEGORY} from '../src/projectHistory';
import {formatTaskNotes} from '../src/subtasks';
import type {Snapshot,Task} from '../src/types';

const day='2026-12-05', previous='2026-12-04', tomorrow='2026-12-06',stamp='2026-12-05T09:00:00.000Z';
const base={createdAt:stamp,updatedAt:stamp,deletedAt:null,sortKey:'1'};
function task(id:string,fields:Partial<Task>={}):Task {
  return {...base,id,title:id,categoryId:'inbox',sectionId:null,notes:'',completedAt:null,deadlineDate:null,
    ddayEnabled:false,scheduledDate:day,scheduledStartMinute:null,scheduledEndMinute:null,...fields};
}

test('real deadlines rank both days ahead of missed planned dates',()=>{
  const later=task('deadline tomorrow',{deadlineDate:tomorrow,scheduledDate:previous});
  const late=task('deadline yesterday',{deadlineDate:previous,scheduledDate:tomorrow});
  const old=task('missed scheduled date',{scheduledDate:previous});
  const due=task('deadline today',{deadlineDate:day});
  const important=task('important deadline today',{deadlineDate:day,notes:formatTaskNotes({memo:'',subtasks:[],priority:{important:true,urgent:null}})});
  const excluded=[task('done',{completedAt:stamp}),task('future',{scheduledDate:tomorrow}),task('undated',{scheduledDate:null}),
    task('deleted',{deletedAt:stamp})];
  const rows=dayPlanCandidates([due,old,later,late,important,...excluded],day);
  assert.deepEqual(rows,[important,due,late,later,old]);
  const urgentLate={...late,notes:formatTaskNotes({memo:'',subtasks:[],priority:{important:null,urgent:true}})};
  assert.deepEqual(dayPlanCandidates([...rows.filter(row=>row!==late),urgentLate],day),[urgentLate,important,due,later,old]);
});

test('calendar events and fixed tasks separate free time into usable slots',()=>{
  const early=task('deadline yesterday',{deadlineDate:previous,scheduledDate:previous,scheduledStartMinute:1140,scheduledEndMinute:1180});
  const short=task('short',{deadlineDate:day});
  const overflow=task('overflow',{scheduledStartMinute:1180,scheduledEndMinute:1230});
  const backlog=task('backlog',{scheduledDate:previous});
  const fixed=task('fixed',{scheduledStartMinute:1215,scheduledEndMinute:1230});
  const otherScope=task('other scope',{scheduledStartMinute:1270,scheduledEndMinute:1275});
  const rows=dayPlanCandidates([overflow,fixed,early,short,backlog],day);
  const preview=remainingDayPlan([...rows,otherScope],rows,[
    {startMinute:1190,endMinute:1215},{startMinute:0,endMinute:1440,allDay:true},
  ],{day,start:1130,end:1280,durations:{[early.id]:dayPlanDuration(early),short:15,overflow:70,backlog:70}},1160);
  assert.equal(preview.free,75);
  assert.deepEqual(preview.placements,[
    {id:short.id,time:{start:1160,end:1175}},
    {id:early.id,time:{start:1230,end:1270}},
    {id:overflow.id,time:null},
  ]);
  assert.deepEqual(preview.overflow,[backlog.id,overflow.id]);
});

test('applying preserves two assignments of the same study task and ordinary task metadata',()=>{
  const notes=formatTaskNotes({memo:'study',subtasks:[
    {id:'ch1',title:'Chapter 1',completed:false},{id:'ch2',title:'Chapter 2',completed:false},
  ]});
  const parent=task('study_stage_book',{notes,scheduledDate:null});
  const record=task('slate_study_detail_study_stage_book',{categoryId:HISTORY_CATEGORY,notes:JSON.stringify({slots:[
    {id:'study_slot_one',day:previous,start:1100,end:1130,items:['ch1']},
    {id:'study_slot_two',day,start:1110,end:1140,items:['ch2']},
  ]})});
  const ordinary=task('ordinary',{deadlineDate:previous,notes:'memo',scheduledStartMinute:1200,scheduledEndMinute:1230});
  const data:Snapshot={categories:[{...base,id:'inbox',name:'Inbox'}],sections:[],tasks:[parent,record,ordinary]};
  const changes=dayPlanChanges(data,day,[
    {id:'study_slot_one',time:{start:1150,end:1180}},
    {id:'study_slot_two',time:null},
    {id:'ordinary',time:null},
  ]);
  assert.equal(changes.length,2);
  const next={...data,tasks:data.tasks.map(row=>(changes.find(change=>change.value.id===row.id)?.value??row) as Task)};
  const byId=new Map(timetablePlanRows(next,{...next,tasks:[parent,next.tasks[2]]}).map(row=>[row.id,row]));
  assert.equal(byId.get('study_slot_one')?.scheduledDate,day);
  assert.equal(byId.get('study_slot_one')?.scheduledStartMinute,1150);
  assert.equal(byId.get('study_slot_two')?.scheduledDate,day);
  assert.equal(byId.get('study_slot_two')?.scheduledStartMinute,null);
  assert.equal(byId.get('ordinary')?.deadlineDate,previous);
  assert.equal(byId.get('ordinary')?.notes,'memo');
});
