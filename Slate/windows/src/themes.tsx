import {t as tr,localeTag} from './i18n';
import { useEffect, useState, type CSSProperties } from 'react';
import { bridge } from './bridge';
import { DEFAULT_THEME, LEGACY_THEMES, THEMES, isThemeId, resolveThemeId, themeById, type ThemeId } from './themeCatalog';
import {createThemeScheduleSettings,scheduledTheme,type ThemeSchedule} from './themeSchedule';
export { THEMES, type ThemeId } from './themeCatalog';
export const THEME_IDENTITY_CAPTIONS:Record<ThemeId,string>={
 achilles:'Shield & Spear',
 zeus:'Olympus',hera:'Queen of Peacocks',poseidon:'The Trident',athena:'Bronze Shield',apollo:'Lyre of the Sun',artemis:'Moonlit Huntress',aphrodite:'Pearl & Seashell',ares:'Helm of War',hephaestus:'The Forge',demeter:'Golden Wheatfields',hermes:'Winged Messenger',dionysus:'Grapevines & Ivy',heracles:'The Lion Skin',theseus:'Hero of the Labyrinth',orpheus:'The Golden Lyre',hestia:'The Sacred Hearth',hades:'King of the Underworld',persephone:'Pomegranate & Spring',psyche:'Butterfly Wings',medusa:'Serpents & Stone',prometheus:'The Stolen Fire',nike:'Wings of Victory',nyx:'Primordial Night',moirai:'Threads of Fate',eros:'Love & Desire',
};

type ThemeState = { themeId: ThemeId; error: string };
type ThemeStorage = { read: () => Promise<unknown>; write: (id: ThemeId) => Promise<void>; apply: (id: ThemeId) => void };
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);

/** One device-local queue shared by initialization, selection, and the close handler. */
export function createThemeSettings(storage: ThemeStorage) {
  let state: ThemeState = {themeId: DEFAULT_THEME, error: ''};
  let committed: ThemeId = DEFAULT_THEME, revision = 0, initialized = false;
  let queue: Promise<void> = Promise.resolve();
  const listeners = new Set<(state: ThemeState) => void>();
  const publish = (next: ThemeState) => {
    state = next;
    storage.apply(next.themeId);
    for (const listener of listeners) listener(next);
  };
  const initialize = (): Promise<void> => {
    if (initialized) return queue;
    initialized = true;
    const atStart = revision;
    storage.apply(state.themeId);
    queue = queue.then(async () => {
      let saved: unknown;
      try { saved = await storage.read(); }
      catch (cause) {
        if (revision === atStart) publish({...state, error: tr("저장된 테마를 불러오지 못해 Zeus 테마를 표시합니다. {0}", errorText(cause))});
        return;
      }
      committed = resolveThemeId(saved);
      if (revision === atStart) publish({themeId: committed, error: ''});
      if (typeof saved === 'string' && Object.hasOwn(LEGACY_THEMES, saved)) {
        try { await storage.write(committed); }
        catch (cause) {
          if (revision === atStart) publish({...state, error: tr("이전 테마를 연결했지만 새 설정을 저장하지 못했습니다. {0}", errorText(cause))});
        }
      }
    });
    return queue;
  };
  const setTheme = (id: ThemeId): Promise<void> => {
    if (!isThemeId(id)) return Promise.resolve();
    void initialize();
    const request = ++revision;
    publish({themeId: id, error: ''});
    queue = queue.then(async () => {
      try { await storage.write(id); committed = id; }
      catch (cause) {
        if (revision === request) publish({themeId: committed, error: tr("테마를 저장하지 못해 이전 테마로 돌아갔습니다. {0}", errorText(cause))});
      }
    });
    return queue;
  };
  return {
    getState: () => state, initialize, setTheme,
    subscribe: (listener: (state: ThemeState) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    // A new selection may be queued while an earlier close flush is waiting.
    flush: async () => { let observed: Promise<void>; do { observed = queue; await observed; } while (observed !== queue); },
  };
}

const settings = createThemeSettings({
  read: () => bridge<unknown>('settings.get', {key: 'ui.theme'}),
  write: id => bridge<void>('settings.set', {key: 'ui.theme', value: id}),
  apply: () => {},
});
const scheduleSettings=createThemeScheduleSettings({
  read:()=>bridge<unknown>('settings.get',{key:'ui.themeSchedule'}),
  write:value=>bridge<void>('settings.set',{key:'ui.themeSchedule',value:JSON.stringify(value)}),
});
const applyTheme=(id:ThemeId)=>{
    if (typeof document === 'undefined') return;
    const theme = themeById(id), root = document.documentElement;
    root.dataset.theme = id;
    root.style.colorScheme = theme.scheme;
    for (const [role, color] of Object.entries(theme.palette)) root.style.setProperty(role, color);
};

/** Resolves after pending writes succeed or are reported and rolled back. */
export const flushThemeSettings = async (): Promise<void> => {await Promise.all([settings.flush(),scheduleSettings.flush()]);};

export function useTheme(): {themeId: ThemeId; setTheme: (id: ThemeId) => Promise<void>; error: string;schedule:ThemeSchedule;setSchedule:(value:ThemeSchedule)=>Promise<void>;scheduleError:string} {
  const [state, setState] = useState(settings.getState);
  const [scheduleState,setScheduleState]=useState(scheduleSettings.getState),[now,setNow]=useState(()=>new Date());
  useEffect(() => {
    const unsubscribe = settings.subscribe(setState);
    void settings.initialize();
    return unsubscribe;
  }, []);
  useEffect(()=>{
    const unsubscribe=scheduleSettings.subscribe(setScheduleState);void scheduleSettings.initialize();
    const refresh=()=>setNow(new Date()),timer=window.setInterval(refresh,30000);
    window.addEventListener('focus',refresh);window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',refresh);
    return()=>{unsubscribe();clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('pageshow',refresh);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  const themeId=scheduledTheme(state.themeId,scheduleState.schedule,now);
  useEffect(()=>applyTheme(themeId),[themeId]);
  return {...state,themeId,setTheme:settings.setTheme,schedule:scheduleState.schedule,setSchedule:scheduleSettings.setSchedule,scheduleError:scheduleState.error};
}

export function MythEmblem({id}: {id: ThemeId}) {
  const symbols = {
    achilles: <><circle cx="27" cy="25" r="13"/><circle cx="27" cy="25" r="9"/><path d="m9 41 5-31-3-5-4 4 2 1M21 21q3-4 6 0t6 0m-12 8q3-4 6 0t6 0M27 16v18"/></>,
    eros: <path d="M24 36C-4 18 17 2 24 16 31 2 52 18 24 36M9 38l30-28m-8 0h8v8"/>,
    moirai: <path d="M12 7v12q0 8 12 8t12 12M24 7v34M36 7v12q0 8-12 8T12 41M8 7h8m4 0h8m4 0h8"/>,
    nyx: <path d="M24 7a17 17 0 1 0 17 23A16 16 0 0 1 24 7M34 8v8m-4-4h8M11 25v4m-2-2h4"/>,
    nike: <path d="M23 39V22C12 24 5 13 6 6c12 0 18 8 18 16C24 8 30 0 42 6c1 7-6 18-17 16M17 39h14"/>,
    prometheus: <path d="M20 39h8l3-18H17zM24 20C7 13 28 2 24 7c0 6 14 9 0 13M16 26h16"/>,
    medusa: <path d="M15 22c0-15 18-15 18 0v7c0 13-18 13-18 0M10 30C0 20 18 10 8 6m30 24c10-10-8-20 2-24M19 24h1m8 0h1m-10 8h8"/>,
    psyche: <path d="M24 17v22M24 24C5-4 0 30 21 28 0 37 21 49 24 30c3 19 24 7 3-2C48 30 43-4 24 24M20 10l4 7 4-7"/>,
    persephone: <path d="M18 12l-2-6 8 4 8-4-2 6M12 19c-8 25 32 25 24 0-3-10-21-10-24 0M19 23h1m8 0h1m-6 7h1"/>,
    hestia: <path d="M10 39V16l14-9 14 9v23H10M24 36c-10-3-6-10-3-14 0 4 7 3 5-4 9 9 8 15-2 18"/>,
    orpheus: <path d="M13 10v13q0 15 11 15t11-15V10M10 10h7m14 0h7M18 18h12M20 18v16m4-16v18m4-18v16"/>,
    hermes: <path d="M24 8v32M12 14q12 14 24 0M12 23q12 14 24 0M8 9l8 4-3 6m27-10-8 4 3 6"/>,
    zeus: <><path d="m26 9-12 17h9l-2 13 14-20h-10z"/><path d="m11 11 3 3m20-3-3 3M8 23h3m26 0h3M13 37l3-3m17 3-3-3"/></>,
    hera: <><path d="m11 18 5 14h16l5-14-9 7-4-12-4 12zM16 36h16"/><circle cx="24" cy="10" r="2"/><circle cx="10" cy="15" r="2"/><circle cx="38" cy="15" r="2"/></>,
    poseidon: <><path d="M24 9v29M14 12v9a10 10 0 0 0 20 0v-9M10 16l4-5 4 5m2-2 4-6 4 6m2 2 4-5 4 5M9 36q4-4 8 0t8 0 8 0 7 0"/></>,
    hades: <><path d="M13 37V20a11 11 0 0 1 22 0v17M9 37h30M18 37V22a6 6 0 0 1 12 0v15m-9-12 3 3 3-3m-3 3v5"/></>,
    athena: <><path d="m24 8 14 6-2 15q-4 8-12 12-8-4-12-12l-2-15z"/><path d="m17 18 1-4 6 5 6-5 1 4M22 29l2 3 2-3"/><circle cx="19" cy="23" r="4"/><circle cx="29" cy="23" r="4"/></>,
    apollo: <><circle cx="24" cy="18" r="7"/><path d="M24 7V4m0 29v-3M13 18h-3m28 0h-3M16 10l-2-2m18 2 2-2M15 30v4q0 8 9 8t9-8v-4M20 31v8m4-9v11m4-10v8"/></>,
    artemis: <><path d="M23 8a16 16 0 1 0 17 20A14 14 0 0 1 23 8Z"/><path d="m28 11 7 7-12 12m3-17 5 1m3 4 1 5"/></>,
    aphrodite: <><path d="M24 36C14 36 8 30 10 21c1-5 7-8 14-8s13 3 14 8c2 9-4 15-14 15Zm0 0V14m0 22-8-20m8 20 8-20m-8 20-13-12m13 12 13-12M17 40h14"/><circle cx="24" cy="9" r="2"/></>,
    ares: <><path d="m12 38 22-26m-7-1 10-3-1 10M13 27l9 8M24 39c-9-4-13-11-12-22l10-4m5 5 9 3c-1 8-4 13-8 17"/></>,
    hephaestus: <><path d="m11 18 10-9 13 8-5 6-9-6-4 4zM23 21l10 16-5 3-10-17M8 34h12l2 6H11l-3-6Zm-1-4h14v4H7z"/></>,
    demeter: <><path d="M24 40V9M24 19c-8 0-12-3-12-8 7 0 12 3 12 8Zm0 9c-8 0-12-3-12-8 7 0 12 3 12 8Zm0-5c8 0 12-3 12-8-7 0-12 3-12 8Zm0 10c8 0 12-3 12-8-7 0-12 3-12 8Z"/></>,
    dionysus: <><path d="M24 15V9m0 4q7-8 13-3-4 6-13 3"/><circle cx="17" cy="21" r="5"/><circle cx="28" cy="21" r="5"/><circle cx="22" cy="30" r="5"/><circle cx="32" cy="30" r="5"/><circle cx="27" cy="39" r="4"/></>,
    heracles: <><path d="m24 7 6 4 7 1 2 8 3 6-5 5-2 8-8 1-6 2-6-5-6-3 1-8-1-7 7-3z"/><path d="M15 20c0-10 18-10 18 0v8q-2 8-9 8t-9-8zM19 24h1m8 0h1m-7 4h4l-2 3zM24 31v3"/></>,
    theseus: <><path d="M9 38V10h30v28H19V20h10v9h-3M14 38V15h20v18H24M14 38h20M9 24h5"/></>,
  };
  return <svg viewBox="0 0 48 48" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{symbols[id]}</svg>;
}

export function ThemePicker({ themeId, onSelect }: {
  themeId: ThemeId;
  onSelect: (id: ThemeId) => void | Promise<void>;
}) {
  return <div className="theme-picker" role="group" aria-label={tr("색상 테마 선택")}>
    {THEMES.map(theme => <button key={theme.id} type="button"
      className={`theme-option ${themeId === theme.id ? 'chosen' : ''}`}
      style={{'--preview-bg': theme.palette['--sidebar'], '--preview-surface': theme.palette['--canvas'], '--preview-ink': theme.palette['--blue'], '--preview-ornament': theme.palette['--ornament']} as CSSProperties}
      aria-label={tr("{0} 테마", theme.name)} aria-pressed={themeId === theme.id}
      title={tr(theme.description)} onClick={() => { void onSelect(theme.id); }}>
      <span className="theme-preview" aria-hidden="true">
        <span className="theme-emblem"><MythEmblem id={theme.id}/></span>
        <span className="theme-preview-lines"><span/><span/><span/></span>
        <span className="theme-scheme">{theme.scheme === 'dark' ? tr("밤") : tr("낮")}</span>
      </span>
      <span className="theme-name" lang="en">{theme.name}<span className="theme-check" aria-hidden="true">{themeId === theme.id ? '✓' : ''}</span></span>
      <span className="theme-description">{tr(theme.description)}</span>
      <span className="theme-swatches" aria-hidden="true">{theme.colors.map((color, index) => <span key={index} style={{backgroundColor: color}}/>)}</span>
    </button>)}
  </div>;
}

export function MythThemeIdentity({id,onOpen}: {id: ThemeId;onOpen:()=>void}) {
  const theme = themeById(id);
  return <button type="button" className="myth-identity" aria-label={tr("테마 설정")} title={theme.name+tr(" · 클릭하여 테마 변경")} onClick={onOpen}>
    <span className="myth-identity-emblem"><MythEmblem id={id}/></span>
    <span className="myth-identity-caption"><strong lang="en">{theme.name}</strong><small lang="en">{THEME_IDENTITY_CAPTIONS[id]}</small></span>
  </button>;
}
