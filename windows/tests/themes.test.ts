import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {THEMES, LEGACY_THEMES, contrastRatio, resolveThemeId, type ThemeId} from '../src/themeCatalog';
import {createThemeSettings, ThemePicker, MythThemeIdentity} from '../src/themes';

const deferred = <T>() => {
  let resolve!: (value: T) => void, reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};
const turn = () => new Promise<void>(resolve => setImmediate(resolve));
const expected = ["zeus","hera","poseidon","athena","apollo","artemis","aphrodite","ares","hephaestus","demeter","hermes","dionysus","heracles","theseus","orpheus","hestia","hades","persephone","psyche","medusa","prometheus","nike","nyx","moirai","eros","achilles"];

test('only the twenty-six requested myth themes are offered in the requested order', () => {
  assert.deepEqual(THEMES.map(theme => theme.id), expected);
  assert.equal(new Set(THEMES.map(theme => theme.name)).size, 26);
  assert.deepEqual(THEMES.filter(theme => theme.scheme === 'dark').map(theme => theme.id), ['artemis','ares','hephaestus','hades','nyx']);
  for (const legacy of Object.keys(LEGACY_THEMES)) assert.equal(THEMES.some(theme => String(theme.id) === legacy), false);
});

test('saved myth IDs remain stable and all six legacy settings map explicitly', () => {
  for (const id of expected) assert.equal(resolveThemeId(id), id);
  for (const [old, next] of Object.entries({slate:'zeus',ocean:'poseidon',forest:'demeter',lavender:'dionysus',rose:'aphrodite',midnight:'hades'})) assert.equal(resolveThemeId(old), next);
  for (const invalid of [null, undefined, '', 'unknown', 'constructor', '__proto__', {}, 2]) assert.equal(resolveThemeId(invalid), 'zeus');
});

test('every theme supplies complete semantic colors with readable text across all surfaces', () => {
  const required = ['--canvas','--surface','--surface-raised','--sidebar','--field','--text','--text-secondary','--muted','--line','--blue','--accent','--accent-hover','--accent-soft','--on-accent','--hover','--focus','--success','--success-bg','--warning','--warning-bg','--danger','--danger-bg','--shadow','--overlay','--toast','--on-toast','--category-1','--category-2','--category-3','--myth-primary','--ornament','--myth-secondary','--strong','--section-band-bg','--section-band-text','--section-band-edge'];
  for (const theme of THEMES) {
    const p: Record<string, string> = theme.palette;
    assert.deepEqual(Object.keys(p).sort(), [...required].sort(), theme.id);
    for (const [role, color] of Object.entries(p)) assert.match(color, /^#[0-9a-f]{6}([0-9a-f]{2})?$/i, `${theme.id} ${role}`);
    for (const foreground of ['--text','--text-secondary','--muted','--blue','--success','--warning','--danger']) {
      for (const background of ['--canvas','--surface','--sidebar','--field','--hover','--accent-soft']) {
        assert.ok(contrastRatio(p[foreground], p[background]) >= 4.5, `${theme.id} ${foreground} on ${background}`);
      }
    }
    for (const [fg, bg] of [['--on-accent','--blue'],['--on-accent','--accent-hover'],['--on-toast','--toast'],['--success','--success-bg'],['--warning','--warning-bg'],['--danger','--danger-bg']]) {
      assert.ok(contrastRatio(p[fg], p[bg]) >= 4.5, `${theme.id} ${fg} on ${bg}`);
    }
  }
});

test('theme cards name each option, identify the chosen theme and include an original emblem', () => {
  const html = renderToStaticMarkup(createElement(ThemePicker, {themeId:'hera', onSelect:()=>{}}));
  assert.equal((html.match(/<button /g) ?? []).length, 26);
  assert.equal((html.match(/<svg /g) ?? []).length, 26);
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1);
  for (const theme of THEMES) assert.ok(html.includes(`aria-label="${theme.name} 테마"`));
  for (const old of ['슬레이트 테마','오션 테마','포레스트 테마','라벤더 테마','로즈 테마','미드나이트 테마']) assert.equal(html.includes(old), false);
});

test('a stored new theme initializes without rewriting a valid preference', async () => {
  const writes: ThemeId[] = [], applied: ThemeId[] = [];
  const settings = createThemeSettings({read:async()=>'athena', write:async id=>{writes.push(id);}, apply:id=>{applied.push(id);}});
  await settings.initialize();
  await settings.initialize();
  assert.deepEqual(settings.getState(), {themeId:'athena',error:''});
  assert.deepEqual(writes, []);
  assert.equal(applied.at(-1), 'athena');
});

test('a legacy preference is migrated once and the close flush waits for that write', async () => {
  const gate = deferred<void>(), writes: ThemeId[] = [];
  const settings = createThemeSettings({read:async()=>'midnight', write:async id=>{writes.push(id);await gate.promise;}, apply:()=>{}});
  void settings.initialize();
  let closed = false;
  const flush = settings.flush().then(()=>{closed=true;});
  await turn();
  assert.equal(settings.getState().themeId, 'hades');
  assert.equal(closed, false);
  gate.resolve();
  await flush;
  assert.deepEqual(writes, ['hades']);
});

test('selection during delayed initial read is not replaced by the stored theme', async () => {
  const read = deferred<unknown>(), writes: ThemeId[] = [];
  const settings = createThemeSettings({read:()=>read.promise, write:async id=>{writes.push(id);}, apply:()=>{}});
  const selected = settings.setTheme('apollo');
  assert.equal(settings.getState().themeId, 'apollo');
  read.resolve('ocean');
  await selected;
  assert.equal(settings.getState().themeId, 'apollo');
  assert.deepEqual(writes, ['poseidon','apollo']);
});

test('rapid choices write in order while the last choice is visible immediately', async () => {
  const gate = deferred<void>(), writes: ThemeId[] = [];
  const settings = createThemeSettings({read:async()=>null, write:async id=>{writes.push(id);if(id==='hera')await gate.promise;}, apply:()=>{}});
  await settings.initialize();
  void settings.setTheme('hera');
  void settings.setTheme('ares');
  void settings.setTheme('theseus');
  await turn();
  assert.deepEqual(writes, ['hera']);
  assert.equal(settings.getState().themeId, 'theseus');
  gate.resolve();
  await settings.flush();
  assert.deepEqual(writes, ['hera','ares','theseus']);
});

test('flush also waits for a newer write added while its earlier write is pending', async () => {
  const first = deferred<void>(), second = deferred<void>();
  const settings = createThemeSettings({read:async()=>null, write:id=>id==='hera'?first.promise:second.promise, apply:()=>{}});
  await settings.initialize();
  void settings.setTheme('hera');
  let closed = false;
  const flush = settings.flush().then(()=>{closed=true;});
  void settings.setTheme('demeter');
  first.resolve();
  await turn();
  assert.equal(closed, false);
  second.resolve();
  await flush;
  assert.equal(settings.getState().themeId, 'demeter');
});

test('write failure reports the error and restores the durable theme before close', async () => {
  const applied: ThemeId[] = [];
  const settings = createThemeSettings({read:async()=>'poseidon', write:async()=>{throw new Error('disk full');}, apply:id=>{applied.push(id);}});
  await settings.initialize();
  await settings.setTheme('aphrodite');
  await settings.flush();
  assert.equal(settings.getState().themeId, 'poseidon');
  assert.match(settings.getState().error, /disk full/);
  assert.equal(applied.at(-1), 'poseidon');
});

test('a failed earlier choice does not roll back a newer successful choice', async () => {
  const settings = createThemeSettings({read:async()=>'athena', write:async id=>{if(id==='hera')throw new Error('first failed');}, apply:()=>{}});
  await settings.initialize();
  void settings.setTheme('hera');
  await settings.setTheme('heracles');
  assert.deepEqual(settings.getState(), {themeId:'heracles',error:''});
});

test('the latest failure restores the most recent successful queued choice', async () => {
  const settings = createThemeSettings({read:async()=>'zeus', write:async id=>{if(id==='ares')throw new Error('latest failed');}, apply:()=>{}});
  await settings.initialize();
  void settings.setTheme('artemis');
  await settings.setTheme('ares');
  assert.equal(settings.getState().themeId, 'artemis');
  assert.match(settings.getState().error, /latest failed/);
  await settings.setTheme('dionysus');
  assert.deepEqual(settings.getState(), {themeId:'dionysus',error:''});
});

test('read failure exposes a useful fallback and a later successful selection recovers', async () => {
  const settings = createThemeSettings({read:async()=>{throw new Error('read failed');}, write:async()=>{}, apply:()=>{}});
  await settings.initialize();
  assert.equal(settings.getState().themeId, 'zeus');
  assert.match(settings.getState().error, /read failed/);
  await settings.setTheme('hephaestus');
  assert.deepEqual(settings.getState(), {themeId:'hephaestus',error:''});
});

test('migration failure keeps the mapped appearance and reports that it was not persisted', async () => {
  const settings = createThemeSettings({read:async()=>'lavender', write:async()=>{throw new Error('migration failed');}, apply:()=>{}});
  await settings.initialize();
  await settings.flush();
  assert.equal(settings.getState().themeId, 'dionysus');
  assert.match(settings.getState().error, /migration failed/);
});

test('each deity has its own canvas, sidebar, color story and visible identity', () => {
  assert.equal(new Set(THEMES.map(t=>t.palette['--canvas'])).size,26);
  assert.equal(new Set(THEMES.map(t=>t.palette['--sidebar'])).size,26);
  assert.equal(new Set(THEMES.map(t=>t.colors.slice(0,3).join(','))).size,26);
  for (const theme of THEMES) {
    assert.notEqual(theme.palette['--category-1'],theme.palette['--category-2'],theme.id);
    const html=renderToStaticMarkup(createElement(MythThemeIdentity,{id:theme.id,onOpen:()=>{}}));
    assert.ok(html.includes(theme.name));assert.ok(html.includes('<svg '));
    assert.match(html,/<small lang="en">[A-Za-z &;]+<\/small>/);
  }
});
