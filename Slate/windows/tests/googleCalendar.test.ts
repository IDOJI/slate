import assert from 'node:assert/strict';
import test from 'node:test';
import {canWriteGoogleCalendar,googleDayBounds,googleEventForDay,googleEventUrl,googleReadOnlyStatus,googleImportFields,googleImportedTaskId,googlePushPayload,googleUpdatePayload,type GoogleCalendar,type GoogleEvent} from '../src/googleCalendar';
import type {Task} from '../src/types';
const day='2026-09-11';
const local=(hour:number,minute=0)=>new Date(2026,8,11,hour,minute).toISOString();
const event=(patch:Partial<GoogleEvent>={}):GoogleEvent=>({id:'evt',summary:'Google 공부',start:{dateTime:local(9)},end:{dateTime:local(10)},...patch});
const calendar:GoogleCalendar={id:'calendar@example.com',summary:'개인',accessRole:'owner'};
const task:Task={id:'task',title:'교재 공부',notes:'메모',categoryId:'inbox',sectionId:null,sortKey:'a',scheduledDate:day,scheduledStartMinute:1425,scheduledEndMinute:1440,deadlineDate:null,ddayEnabled:false,completedAt:null,deletedAt:null,createdAt:local(0),updatedAt:local(0)};

test('old host write capabilities cannot enable editing or invalidate an existing connection',()=>{
 const source={configured:true,connected:true,connecting:false,lastError:'',mode:'oauth',canCreate:true,canDelete:true};
 const status=googleReadOnlyStatus({...source,oauth:source});
 assert.equal(status.connected,true);assert.equal(status.readOnly,true);assert.equal(status.canCreate,false);assert.equal(status.canDelete,false);assert.equal(status.oauth?.canCreate,false);assert.equal(source.canCreate,true);
});
test('opening an event uses only secure Google Calendar links and falls back to its local date',()=>{
 for(const htmlLink of ['https://calendar.google.com/calendar/event?eid=fixture','https://www.google.com/calendar/event?eid=fixture'])assert.equal(googleEventUrl({htmlLink,scheduledDate:day}),htmlLink);
 for(const htmlLink of ['', 'javascript:alert(1)','https://calendar.google.com.evil.example/event','https://calendar.google.com@evil.example/event','http://calendar.google.com/calendar/event','https://calendar.google.com:444/calendar/event','https://www.google.com/search?q=fixture'])assert.equal(googleEventUrl({htmlLink,scheduledDate:day}),'https://calendar.google.com/calendar/u/0/r/day/2026/9/11');
 assert.throws(()=>googleEventUrl({htmlLink:'',scheduledDate:'2026-02-30'}));
});

test('editing an ordinary Google event preserves identity, etag and date with next-day midnight',()=>{
 const source={...googleEventForDay(event({id:'series_20260911T000000Z',etag:'"version-1"'}),calendar.id,day)!,editable:true};
 const original=JSON.stringify(source),payload=googleUpdatePayload(source,{title:' 수정 제목 ',notes:'memo',startMinute:1425,endMinute:1440});
 assert.equal(payload.eventId,'series_20260911T000000Z');assert.equal(payload.etag,'"version-1"');assert.equal(payload.calendarId,calendar.id);assert.equal(payload.changes.title,'수정 제목');assert.equal(payload.changes.start,local(23,45));assert.equal(payload.changes.end,local(24));assert.equal(source.recurring,false);assert.equal(JSON.stringify(source),original);
 assert.throws(()=>googleUpdatePayload({...source,recurring:true},{title:'no'}),/반복/);
 assert.deepEqual(Object.keys(payload).sort(),['calendarId','eventId','etag','changes'].sort());
});
test('iCal/read-only, stale, invalid and clipped time edits are rejected; all-day title editing stays possible',()=>{
 const source={...googleEventForDay(event({etag:'v1'}),calendar.id,day)!,editable:true};
 assert.throws(()=>googleUpdatePayload({...source,editable:false},{title:'No'}),/권한/);assert.throws(()=>googleUpdatePayload({...source,etag:undefined},{title:'No'}),/권한/);
 assert.throws(()=>googleUpdatePayload(source,{startMinute:600,endMinute:540}),/시간/);assert.throws(()=>googleUpdatePayload(source,{title:' '}),/제목/);
 const clipped={...googleEventForDay(event({etag:'v1',start:{dateTime:local(-1)}}),calendar.id,day)!,editable:true};assert.equal(clipped.timeEditable,false);assert.throws(()=>googleUpdatePayload(clipped,{startMinute:60,endMinute:120}),/시간/);
 const allDay={...googleEventForDay(event({etag:'v1',start:{date:day},end:{date:'2026-09-12'}}),calendar.id,day)!,editable:true};assert.deepEqual(googleUpdatePayload(allDay,{title:'Edited'}).changes,{title:'Edited'});assert.throws(()=>googleUpdatePayload(allDay,{startMinute:0,endMinute:30}),/시간/);
});

test('day query bounds cover local midnight to the next local midnight',()=>{
  const bounds=googleDayBounds(day);assert.equal(bounds.timeMin,local(0));assert.equal(bounds.timeMax,local(24));
  assert.throws(()=>googleDayBounds('2026-02-30'));assert.throws(()=>googleDayBounds('not-a-date'));
});
test('timed Google events use local wall clock minutes and clip across midnight',()=>{
  const normal=googleEventForDay(event(),calendar.id,day)!;assert.equal(normal.startMinute,540);assert.equal(normal.endMinute,600);
  const crossing=googleEventForDay(event({start:{dateTime:local(-1)},end:{dateTime:local(2)}}),calendar.id,day)!;
  assert.equal(crossing.startMinute,0);assert.equal(crossing.endMinute,120);
  assert.equal(googleEventForDay(event({start:{dateTime:local(23,45)},end:{dateTime:local(25)}}),calendar.id,day)!.endMinute,1440);
});
test('all-day end dates are exclusive and imports stay without invented times',()=>{
  const all=event({start:{date:'2026-09-10'},end:{date:'2026-09-12'}});
  const shown=googleEventForDay(all,calendar.id,day)!;assert.equal(shown.allDay,true);
  assert.equal(googleEventForDay(all,calendar.id,'2026-09-12'),null);
  assert.equal(googleImportFields(shown).scheduledStartMinute,null);assert.equal(googleImportFields(shown).scheduledEndMinute,null);
});
test('cancelled, non-overlapping, reversed and malformed events are excluded',()=>{
  for(const candidate of [event({status:'cancelled'}),event({start:{dateTime:local(24)},end:{dateTime:local(25)}}),event({start:{dateTime:'invalid'}}),event({start:{dateTime:local(11)},end:{dateTime:local(10)}})])assert.equal(googleEventForDay(candidate,calendar.id,day),null);
});
test('23:45 to 24:00 push uses next-day midnight and exposes no auth fields',()=>{
  const payload=googlePushPayload(task,calendar);assert.equal(payload.start,local(23,45));assert.equal(payload.end,local(24));
  assert.deepEqual(Object.keys(payload).sort(),['calendarId','taskId','title','notes','start','end'].sort());
});
test('read-only calendars and tasks without valid scheduled times cannot be sent',()=>{
  assert.equal(canWriteGoogleCalendar({...calendar,accessRole:'reader'}),false);assert.equal(canWriteGoogleCalendar({...calendar,accessRole:'writer'}),true);
  assert.throws(()=>googlePushPayload(task,{...calendar,accessRole:'reader'}),/읽기 전용/);
  assert.throws(()=>googlePushPayload({...task,scheduledStartMinute:null},calendar));assert.throws(()=>googlePushPayload({...task,deletedAt:local(0)},calendar));
});
test('imports retain source notes and the selected date/time within local field limits',()=>{
  const shown=googleEventForDay(event({description:'원본 메모',htmlLink:'https://calendar.google.com/calendar/event?eid=example'}),calendar.id,day)!;
  const imported=googleImportFields(shown);assert.equal(imported.scheduledDate,day);assert.equal(imported.scheduledStartMinute,540);assert.match(imported.notes,/원본 메모/);assert.match(imported.notes,/Google Calendar:/);
  assert.equal(googleImportFields({...shown,title:'x'.repeat(501),notes:'x'.repeat(50001)}).title.length,500);assert.equal(googleImportFields({...shown,notes:'x'.repeat(50001)}).notes.length,50000);
});
test('repeat imports have stable IDs while calendars, events and selected days are isolated',async()=>{
  const shown=googleEventForDay(event(),calendar.id,day)!;
  const first=await googleImportedTaskId(shown);assert.equal(await googleImportedTaskId(shown),first);assert.match(first,/^google-[a-f0-9]{32}$/);
  for(const other of [{...shown,calendarId:'other'},{...shown,googleId:'other'},{...shown,scheduledDate:'2026-09-12'}])assert.notEqual(await googleImportedTaskId(other),first);
});
