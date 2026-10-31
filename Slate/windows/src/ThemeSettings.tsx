import {useEffect,useRef} from 'react';
import {t as tr} from './i18n';
import {ThemePicker,type ThemeId} from './themes';
import type {Appearance} from './appearance';

export function ThemeSettings({themeId,onTheme,themeError,appearance,onAppearance,onClose}:{themeId:ThemeId;onTheme:(id:ThemeId)=>Promise<void>;themeError:string;appearance:Appearance;onAppearance:(value:Appearance)=>void;onClose:()=>void}){
 const closeButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{const opener=document.activeElement;closeButton.current?.focus();return()=>{if(opener instanceof HTMLElement&&opener.isConnected)opener.focus({preventScroll:true});};},[]);
 return <div className="overlay" onMouseDown={event=>{if(event.button===0&&event.target===event.currentTarget)onClose();}}><div className="dialog settings-dialog theme-settings-dialog" role="dialog" aria-modal="true" aria-label={tr('테마 설정')} onKeyDown={event=>{
  if(event.key!=='Tab')return;
  const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  if(event.shiftKey&&document.activeElement===buttons[0]){event.preventDefault();buttons.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===buttons.at(-1)){event.preventDefault();buttons[0]?.focus();}
 }}>
  <div className="dialog-heading"><h2>{tr('테마 설정')}</h2><button ref={closeButton} type="button" className="icon-button" aria-label={tr('설정 닫기')} onClick={onClose}>×</button></div>
  <div className="settings-tab-content">
   <section className="settings-section"><h3>{tr('화면 스타일')}</h3><div className="appearance-options"><button className="secondary" aria-pressed={appearance==='classic'} onClick={()=>onAppearance('classic')}>{tr('기본 · 미니멀')}</button><button className="secondary" aria-pressed={appearance==='theme'} onClick={()=>onAppearance('theme')}>{tr('신화 테마 색상')}</button></div></section>
   <section className="settings-section"><h3>{tr('신화 테마')}</h3><ThemePicker themeId={themeId} onSelect={onTheme}/>{themeError&&<p className="inline-error" role="alert">{tr(themeError)}</p>}</section>
  </div>
 </div></div>;
}
