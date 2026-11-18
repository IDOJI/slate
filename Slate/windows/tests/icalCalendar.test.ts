import assert from 'node:assert/strict';
import test from 'node:test';
import {icalEventsForDay,icalFeedForDay,isPrivateGoogleIcalUrl} from '../src/icalCalendar';
const calendar=(...events:string[])=>`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Slate test//EN\r\n${events.join('\r\n')}\r\nEND:VCALENDAR\r\n`;
const event=(body:string)=>`BEGIN:VEVENT\r\n${body}\r\nEND:VEVENT`;
const daily=event('UID:daily\r\nDTSTART:20261001T070000\r\nDTEND:20261001T073000\r\nRRULE:FREQ=DAILY\r\nEXDATE:20261008T070000\r\nSUMMARY:기상');

test('iCal retains calendar and event colors plus original URLs when provided',()=>{
 const feed=icalFeedForDay(calendar('X-APPLE-CALENDAR-COLOR:#16a765',event('UID:color\r\nDTSTART:20261007T090000\r\nDTEND:20261007T100000\r\nCOLOR:#DC2127\r\nURL:https://calendar.google.com/calendar/event?eid=synthetic\r\nSUMMARY:Color')),'2026-10-07');
 assert.equal(feed.color,'#16a765');assert.equal(feed.items[0].backgroundColor,'#dc2127');assert.equal(feed.items[0].htmlLink,'https://calendar.google.com/calendar/event?eid=synthetic');
 const absent=icalFeedForDay(calendar(daily),'2026-10-07');assert.equal(absent.color,undefined);assert.equal(absent.items[0].backgroundColor,undefined);
});

test('connection is enabled only for private Google HTTPS iCal addresses',()=>{
 const url='https://calendar.google.com/calendar/ical/test%40example.test/private-testsecret/basic.ics';
 assert.equal(isPrivateGoogleIcalUrl(url),true);assert.equal(isPrivateGoogleIcalUrl(` ${url} `),true);
 for(const invalid of ['', 'not a url',url.replace('https:','http:'),url.replace('calendar.google.com','calendar.google.com.evil.test'),url.replace('private-testsecret','public'),url+'?key=abc',url+'#fragment',url.replace('calendar.google.com','user@calendar.google.com'),url.replace('calendar.google.com','calendar.google.com:8443')])assert.equal(isPrivateGoogleIcalUrl(invalid),false,invalid);
});
test('daily RRULE expands only the selected day and EXDATE excludes an occurrence',()=>{
 const rows=icalEventsForDay(calendar(daily),'2026-10-07');assert.equal(rows.length,1);assert.equal(new Date(rows[0].start.dateTime!).getHours(),7);assert.equal(rows[0].id,'daily::2026-10-07T07:00:00');assert.equal(icalEventsForDay(calendar(daily),'2026-10-08').length,0);
});
test('weekly BYDAY, COUNT, RDATE and all-day events keep their intended date ranges',()=>{
 const weekly=event('UID:weekly\r\nDTSTART:20261005T180000\r\nDURATION:PT1H\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=3\r\nSUMMARY:운동');
 const extra=event('UID:extra\r\nDTSTART:20261001T120000\r\nDTEND:20261001T123000\r\nRDATE:20261007T120000\r\nSUMMARY:점심');
 const all=event('UID:all\r\nDTSTART;VALUE=DATE:20261007\r\nDTEND;VALUE=DATE:20261009\r\nSUMMARY:휴가');
 assert.equal(icalEventsForDay(calendar(weekly),'2026-10-07').length,1);assert.equal(icalEventsForDay(calendar(weekly),'2026-10-12').length,0);
 const rows=icalEventsForDay(calendar(extra,all),'2026-10-07');assert.equal(rows.length,2);assert.equal(rows.find(r=>r.id==='all')!.end.date,'2026-10-09');assert.equal(icalEventsForDay(calendar(all),'2026-10-09').length,0);
});
test('moved and cancelled recurrence exceptions replace originals without duplicates',()=>{
 const moved=event('UID:daily\r\nRECURRENCE-ID:20261006T070000\r\nDTSTART:20261007T090000\r\nDTEND:20261007T100000\r\nSUMMARY:변경된 기상');
 const cancelled=event('UID:daily\r\nRECURRENCE-ID:20261007T070000\r\nDTSTART:20261007T070000\r\nDTEND:20261007T073000\r\nSTATUS:CANCELLED');
 const rows=icalEventsForDay(calendar(daily,moved,cancelled),'2026-10-07');assert.equal(rows.length,1);assert.equal(rows[0].summary,'변경된 기상');assert.equal(rows[0].id,'daily::2026-10-06T07:00:00');
});
test('UTC and VTIMEZONE preserve instants, folded titles are unfolded',()=>{
 const zone='BEGIN:VTIMEZONE\r\nTZID:Asia/Seoul\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:+0900\r\nTZOFFSETTO:+0900\r\nEND:STANDARD\r\nEND:VTIMEZONE';
 const timed=event('UID:zone\r\nDTSTART;TZID=Asia/Seoul:20261007T070000\r\nDTEND;TZID=Asia/Seoul:20261007T080000\r\nSUMMARY:긴 제목\r\n 이어짐');
 const rows=icalEventsForDay(calendar(zone,timed),'2026-10-07');assert.equal(rows[0].start.dateTime,'2026-10-06T22:00:00.000Z');assert.equal(rows[0].summary,'긴 제목이어짐');
 assert.throws(()=>icalEventsForDay('not a calendar','2026-10-07'));
});

test('recurring wall-clock times follow VTIMEZONE daylight saving transitions',()=>{
 const zone='BEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:STANDARD\r\nDTSTART:19701101T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:19700308T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nTZOFFSETFROM:-0500\r\nTZOFFSETTO:-0400\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE';
 const recurring=event('UID:dst\r\nDTSTART;TZID=America/New_York:20260301T090000\r\nDTEND;TZID=America/New_York:20260301T100000\r\nRRULE:FREQ=WEEKLY;COUNT=3\r\nSUMMARY:DST 루틴');
 assert.equal(icalEventsForDay(calendar(zone,recurring),'2026-03-01')[0].start.dateTime,'2026-03-01T14:00:00.000Z');
 assert.equal(icalEventsForDay(calendar(zone,recurring),'2026-03-08')[0].start.dateTime,'2026-03-08T13:00:00.000Z');
});
