import assert from 'node:assert/strict';
import test from 'node:test';
import {createThemeScheduleSettings,DEFAULT_THEME_SCHEDULE,scheduledTheme,validateThemeSchedule,type ThemeSchedule} from '../src/themeSchedule';
const schedule:ThemeSchedule={...DEFAULT_THEME_SCHEDULE,enabled:true};
const at=(time:string)=>new Date(`2026-11-23T${time}:00`);
test('automatic themes use local day/night boundaries and manual mode retains its preference',()=>{
  for(const [time,theme] of [['00:00','nyx'],['06:59','nyx'],['07:00','zeus'],['18:59','zeus'],['19:00','nyx'],['23:59','nyx']])assert.equal(scheduledTheme('hera',schedule,at(time)),theme);
  assert.equal(scheduledTheme('hera',DEFAULT_THEME_SCHEDULE,at('12:00')),'hera');
  const reversed={...schedule,dayStart:'20:00',nightStart:'06:00'};
  assert.equal(scheduledTheme('hera',reversed,at('23:00')),'zeus');assert.equal(scheduledTheme('hera',reversed,at('05:59')),'zeus');assert.equal(scheduledTheme('hera',reversed,at('06:00')),'nyx');
});
test('invalid times, equal boundaries and unknown themes cannot overwrite saved preferences',()=>{
  for(const value of [null,{},[],{...schedule,dayStart:'24:00'},{...schedule,nightStart:'07:00'},{...schedule,nightStart:''},{...schedule,dayTheme:'constructor'},{...schedule,enabled:1}])assert.throws(()=>validateThemeSchedule(value));
});
test('saved schedules reload without writes and malformed storage is retained',async()=>{
  let writes=0;const saved=createThemeScheduleSettings({read:async()=>JSON.stringify(schedule),write:async()=>{writes++;}});await saved.initialize();assert.deepEqual(saved.getState().schedule,schedule);assert.equal(writes,0);
  const broken=createThemeScheduleSettings({read:async()=>'{broken',write:async()=>{writes++;}});await broken.initialize();assert.equal(broken.getState().schedule.enabled,false);assert.ok(broken.getState().error);assert.equal(writes,0);
});
test('save-and-quit waits for pending writes, and restart reads the durable choice',async()=>{
  let release!:()=>void,stored:unknown=null;const gate=new Promise<void>(resolve=>{release=resolve;});
  const settings=createThemeScheduleSettings({read:async()=>null,write:async value=>{await gate;stored=JSON.stringify(value);}});
  void settings.setSchedule(schedule);let closed=false;const flush=settings.flush().then(()=>{closed=true;});await new Promise(resolve=>setImmediate(resolve));assert.equal(closed,false);release();await flush;
  const restarted=createThemeScheduleSettings({read:async()=>stored,write:async()=>{throw Error('must not write');}});await restarted.initialize();assert.deepEqual(restarted.getState().schedule,schedule);
});
test('failed saves restore the previous durable schedule and permit retry',async()=>{
  let fail=true;const settings=createThemeScheduleSettings({read:async()=>JSON.stringify(schedule),write:async()=>{if(fail)throw Error('disk full');}});await settings.initialize();
  const next={...schedule,nightTheme:'hades' as const};await settings.setSchedule(next);assert.deepEqual(settings.getState().schedule,schedule);assert.ok(settings.getState().error);
  fail=false;await settings.setSchedule(next);assert.deepEqual(settings.getState().schedule,next);assert.equal(settings.getState().error,'');
});
test('a delayed load and an earlier failed save cannot replace the newest choice',async()=>{
  let release!:(value:unknown)=>void;const read=new Promise(resolve=>{release=resolve;}),writes:ThemeSchedule[]=[];
  const settings=createThemeScheduleSettings({read:()=>read,write:async value=>{writes.push(value);if(value.nightTheme==='hades')throw Error('failed');}});
  const first=settings.setSchedule({...schedule,nightTheme:'hades'}),last=settings.setSchedule({...schedule,nightTheme:'ares'});release(JSON.stringify(schedule));await Promise.all([first,last]);await settings.flush();
  assert.equal(settings.getState().schedule.nightTheme,'ares');assert.equal(settings.getState().error,'');assert.equal(writes.length,2);
});
