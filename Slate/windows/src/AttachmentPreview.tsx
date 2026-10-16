import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {t as tr} from './i18n';
import {formatBytes,type Attachment} from './attachments';
import './attachment-preview.css';

export function AttachmentPreview({item,onClose}:{item:Attachment;onClose:()=>void}){
 const dialog=useRef<HTMLDivElement>(null),close=useRef<HTMLButtonElement>(null),[original,setOriginal]=useState(false),[size,setSize]=useState<{width:number;height:number}|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{
  const opener=document.activeElement,background=document.querySelector<HTMLElement>('.app-shell'),wasInert=background?.inert??false;
  if(background)background.inert=true;close.current?.focus({preventScroll:true});
  return()=>{if(background)background.inert=wasInert;if(opener instanceof HTMLElement&&opener.isConnected)opener.focus({preventScroll:true});};
 },[]);
 const minimal=document.querySelector('.app-shell')?.classList.contains('things-appearance');
 return createPortal(<div className="attachment-preview-overlay" onMouseDown={event=>{if(event.button===0&&event.target===event.currentTarget)onClose();}}>
  <div ref={dialog} className={`attachment-preview ${minimal?'things-appearance':''}`} role="dialog" aria-modal="true" aria-label={tr('{0} 이미지 미리보기',item.name)} onKeyDown={event=>{
   event.stopPropagation();
   if(event.key==='Escape'){event.preventDefault();onClose();}
   if(event.key==='Tab'){const controls=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]')],first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
  }}>
   <header className="attachment-preview-header"><div><h2 title={item.name}>{item.name}</h2><small>{formatBytes(item.size)}{size&&` · ${size.width} × ${size.height}`}</small></div><div className="attachment-preview-controls"><button type="button" aria-pressed={!original} disabled={failed} onClick={()=>setOriginal(false)}>{tr('화면에 맞춤')}</button><button type="button" aria-pressed={original} disabled={failed} onClick={()=>setOriginal(true)}>{tr('실제 크기 (100%)')}</button><button ref={close} type="button" className="attachment-preview-close" aria-label={tr('이미지 미리보기 닫기')} title={tr('이미지 미리보기 닫기')} onClick={onClose}>×<kbd>Esc</kbd></button></div></header>
   <div className={`attachment-preview-stage ${original?'original':'fit'}`} tabIndex={0} role="region" aria-label={tr('첨부 이미지')}>
    {failed?<p role="alert">{tr('이미지를 표시할 수 없습니다.')}</p>:<img src={item.data} alt={item.name} draggable={false} onLoad={event=>setSize({width:event.currentTarget.naturalWidth,height:event.currentTarget.naturalHeight})} onError={()=>setFailed(true)}/>}
   </div>
  </div>
 </div>,document.body);
}
