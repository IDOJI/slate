import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {calendarDateLabel,formatCalendarDate,formatCalendarWeekday} from '../src/calendarDates';
import {CALENDAR_DATE_DISPLAY_KEY,createCalendarDatePreferences} from '../src/calendarDatePreferences';

test('explicit date orders are zero-padded and independent of language',()=>{
  for(const locale of ['ko-KR','en-US','ja-JP','zh-CN']){
    assert.equal(formatCalendarDate('2026-10-09','yyyy-mm-dd',locale),'2026-10-09');assert.equal(formatCalendarDate('2026-10-09','mm-dd-yyyy',locale),'10-09-2026');assert.equal(formatCalendarDate('2026-10-09','dd-mm-yyyy',locale),'09-10-2026');
    assert.equal(formatCalendarDate('2024-02-29','yyyy-mm-dd',locale),'2024-02-29');assert.equal(formatCalendarDate('2027-01-01','mm-dd-yyyy',locale),'01-01-2027');
  }
});
test('automatic format and full/short weekdays follow the interface language, not UTC',()=>{
  for(const locale of ['ko-KR','en-US','ja-JP','zh-CN'])assert.equal(formatCalendarDate('2026-10-09','locale',locale),new Date('2026-10-09T12:00:00').toLocaleDateString(locale,{year:'numeric',month:'2-digit',day:'2-digit'}));
  assert.equal(formatCalendarWeekday('2026-10-09','long','ko-KR'),'금요일');assert.equal(formatCalendarWeekday('2026-10-09','short','ko-KR'),'금');assert.equal(formatCalendarWeekday('2026-10-09','long','en-US'),'Friday');assert.equal(formatCalendarWeekday('2026-10-09','short','en-US'),'Fri');assert.equal(calendarDateLabel('2026-10-09',{format:'yyyy-mm-dd',weekday:'long'},'ko-KR'),'2026-10-09 금요일');
});
test('invalid calendar dates never produce misleading normalized dates',()=>{
  for(const value of ['2026-02-30','2026-13-01','2026-1-1','', 'not-a-date']){assert.equal(formatCalendarDate(value,'yyyy-mm-dd','en-US'),'—');assert.equal(formatCalendarWeekday(value,'long','ko-KR'),'—');}
});
test('settings default safely without any write; unsupported values do not enter storage',()=>{
  for(const raw of [null,'{}','{"version":2,"format":"mm-dd-yyyy","weekday":"short"}','{"version":1,"format":"bad","weekday":"bad"}']){
    let writes=0;const settings=createCalendarDatePreferences(()=>({getItem:()=>raw,setItem:()=>{writes++;}}));assert.deepEqual(settings.getSnapshot(),{format:'locale',weekday:'long',error:''});assert.equal(writes,0);assert.equal(settings.setDisplay({format:'bad' as any}),false);assert.equal(writes,0);
  }
});
test('changes commit synchronously, combine both fields, and survive recreation',()=>{
  const values=new Map<string,string>(),keys:string[]=[],store={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{keys.push(key);values.set(key,value);}},settings=createCalendarDatePreferences(()=>store);let events=0;
  const stop=settings.subscribe(()=>events++);assert.equal(settings.setDisplay({format:'mm-dd-yyyy'}),true);assert.equal(settings.setDisplay({weekday:'short'}),true);assert.deepEqual(JSON.parse(values.get(CALENDAR_DATE_DISPLAY_KEY)!),{version:1,format:'mm-dd-yyyy',weekday:'short'});assert.deepEqual(keys,[CALENDAR_DATE_DISPLAY_KEY,CALENDAR_DATE_DISPLAY_KEY]);assert.equal(events,2);stop();assert.deepEqual(createCalendarDatePreferences(()=>store).getSnapshot(),{format:'mm-dd-yyyy',weekday:'short',error:''});
});
test('read denial or corrupt JSON surfaces a warning and can be repaired by an explicit choice',()=>{
  let corrupt=true,saved='';const store={getItem:()=>corrupt?'{broken':saved,setItem:(_key:string,value:string)=>{corrupt=false;saved=value;}},settings=createCalendarDatePreferences(()=>store);assert.ok(settings.getSnapshot().error);assert.equal(settings.setDisplay({format:'yyyy-mm-dd'}),true);assert.equal(settings.getSnapshot().error,'');assert.equal(createCalendarDatePreferences(()=>store).getSnapshot().format,'yyyy-mm-dd');assert.ok(createCalendarDatePreferences(()=>{throw new Error('Denied');}).getSnapshot().error);
});
test('write denial retains the durable display and retry clears the error without task or native calls',()=>{
  let denied=false,raw:string|null=null;const settings=createCalendarDatePreferences(()=>({getItem:()=>raw,setItem:(_key,value)=>{if(denied)throw new Error('Denied');raw=value;}}));settings.setDisplay({format:'dd-mm-yyyy'});const durable=raw;denied=true;assert.equal(settings.setDisplay({format:'mm-dd-yyyy',weekday:'short'}),false);assert.equal(raw,durable);assert.equal(settings.getSnapshot().format,'dd-mm-yyyy');assert.equal(settings.getSnapshot().weekday,'long');assert.ok(settings.getSnapshot().error);denied=false;assert.equal(settings.setDisplay({weekday:'short'}),true);assert.equal(settings.getSnapshot().error,'');
  const source=fs.readFileSync(new URL('../src/calendarDatePreferences.ts',import.meta.url),'utf8');assert.doesNotMatch(source,/from ['"]\.\/bridge|bridge\(|['"]settings\.(get|set)['"]|mutation|syncEngine/);
});
