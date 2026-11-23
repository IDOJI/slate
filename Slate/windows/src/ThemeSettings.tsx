import {useEffect,useRef,useState} from 'react';
import {t as tr} from './i18n';
import {ThemePicker,type ThemeId} from './themes';
import type {Appearance} from './appearance';
import {THEMES} from './themeCatalog';
import {validateThemeSchedule,type ThemeSchedule} from './themeSchedule';

export function ThemeSettings({themeId,onTheme,themeError,schedule,onSchedule,scheduleError,appearance,onAppearance,onClose}:{themeId:ThemeId;onTheme:(id:ThemeId)=>Promise<void>;themeError:string;schedule:ThemeSchedule;onSchedule:(value:ThemeSchedule)=>Promise<void>;scheduleError:string;appearance:Appearance;onAppearance:(value:Appearance)=>void;onClose:()=>void}){
 const closeButton=useRef<HTMLButtonElement>(null);
 const [draft,setDraft]=useState(schedule),[error,setError]=useState(''),[busy,setBusy]=useState(false);const pending=useRef(false);
 useEffect(()=>setDraft(schedule),[schedule]);
 const saveSchedule=async()=>{if(pending.current)return;try{const value=validateThemeSchedule(draft);pending.current=true;setBusy(true);setError('');await onSchedule(value);}catch(issue){setError(issue instanceof Error?issue.message:String(issue));}finally{pending.current=false;setBusy(false);}};
 useEffect(()=>{const opener=document.activeElement;closeButton.current?.focus();return()=>{if(opener instanceof HTMLElement&&opener.isConnected)opener.focus({preventScroll:true});};},[]);
 return <div className="overlay" onMouseDown={event=>{if(event.button===0&&event.target===event.currentTarget)onClose();}}><div className="dialog settings-dialog theme-settings-dialog" role="dialog" aria-modal="true" aria-label={tr('테마 설정')} onKeyDown={event=>{
  if(event.key!=='Tab')return;
  const buttons=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled)')];
  if(event.shiftKey&&document.activeElement===buttons[0]){event.preventDefault();buttons.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===buttons.at(-1)){event.preventDefault();buttons[0]?.focus();}
 }}>
  <div className="dialog-heading"><h2>{tr('테마 설정')}</h2><button ref={closeButton} type="button" className="icon-button" aria-label={tr('설정 닫기')} onClick={onClose}>×</button></div>
  <div className="settings-tab-content">
   <section className="settings-section"><h3>{tr('화면 스타일')}</h3><div className="appearance-options"><button className="secondary" aria-pressed={appearance==='classic'} onClick={()=>onAppearance('classic')}>{tr('기본 · 미니멀')}</button><button className="secondary" aria-pressed={appearance==='theme'} onClick={()=>onAppearance('theme')}>{tr('신화 테마 색상')}</button></div></section>
   <section className="settings-section theme-schedule"><h3>{tr('낮·밤 자동 테마')}</h3><label><input type="checkbox" checked={draft.enabled} disabled={busy} onChange={event=>setDraft({...draft,enabled:event.target.checked})}/>{tr('정해진 시각에 테마 자동 전환')}</label><div className="theme-schedule-grid">{(['day','night'] as const).map(period=><div key={period}><label>{tr(period==='day'?'낮 시작':'밤 시작')}<input type="time" aria-label={tr(period==='day'?'낮 시작':'밤 시작')} value={draft[`${period}Start`]} disabled={busy} onChange={event=>setDraft({...draft,[`${period}Start`]:event.target.value})}/></label><label>{tr(period==='day'?'낮 테마':'밤 테마')}<select aria-label={tr(period==='day'?'낮 테마':'밤 테마')} value={draft[`${period}Theme`]} disabled={busy} onChange={event=>setDraft({...draft,[`${period}Theme`]:event.target.value})}>{THEMES.map(theme=><option key={theme.id} value={theme.id}>{theme.name}</option>)}</select></label></div>)}</div><p className="hint">{tr('이 기기의 현재 시각을 기준으로 전환합니다. 자동 전환을 끄면 수동 테마를 사용합니다.')}</p><button type="button" className="secondary" disabled={busy} onClick={()=>void saveSchedule()}>{tr('자동 테마 저장')}</button>{(error||scheduleError)&&<p className="inline-error" role="alert">{tr(error||scheduleError)}</p>}</section>
   <section className="settings-section"><h3>{tr('신화 테마')}</h3>{schedule.enabled&&<p className="hint">{tr('자동 전환을 끄면 선택한 수동 테마가 표시됩니다.')}</p>}<ThemePicker themeId={themeId} onSelect={onTheme}/>{themeError&&<p className="inline-error" role="alert">{tr(themeError)}</p>}</section>
  </div>
 </div></div>;
}
