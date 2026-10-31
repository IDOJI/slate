import {useId,useLayoutEffect,useMemo,useRef,useState,type ClipboardEvent} from 'react';
import {bridge} from './bridge';
import {t as tr} from './i18n';
import {subtaskLinks} from './subtaskLinks';
import './memo-links.css';

type Props={value:string;disabled:boolean;onChange:(value:string)=>void;onPaste:(event:ClipboardEvent<HTMLTextAreaElement>)=>void};

/** Keep the stored memo plain text; the mirror only makes web addresses clickable. */
export function MemoEditor({value,disabled,onChange,onPaste}:Props){
 const id=useId(),input=useRef<HTMLTextAreaElement>(null),preview=useRef<HTMLDivElement>(null),[error,setError]=useState('');
 const parts=useMemo(()=>subtaskLinks(value),[value]),linked=parts.some(part=>part.href);
 const syncPreview=()=>{
  const field=input.current,mirror=preview.current;if(!field||!mirror)return;
  const style=getComputedStyle(field);
  mirror.style.boxSizing='border-box';mirror.style.font=style.font;mirror.style.padding=style.padding;mirror.style.letterSpacing=style.letterSpacing;mirror.style.tabSize=style.tabSize;
  mirror.style.width=`${field.clientWidth+parseFloat(style.borderLeftWidth)+parseFloat(style.borderRightWidth)}px`;
  mirror.scrollTop=field.scrollTop;mirror.scrollLeft=field.scrollLeft;
 };
 useLayoutEffect(syncPreview,[value,linked]);
 useLayoutEffect(()=>{const field=input.current;if(!field)return;const observer=new ResizeObserver(syncPreview);observer.observe(field);return()=>observer.disconnect();},[]);
 const open=(url:string)=>{setError('');void bridge('shell.openUrl',{url}).catch(()=>setError(tr('링크를 열지 못했습니다. 다시 시도해 주세요.')));};
 return <div className="notes-label"><label htmlFor={id}>{tr('메모')}</label>
  <div className={`memo-link-field ${linked?'has-links':''}`}>
   <textarea id={id} ref={input} aria-label={tr('메모')} disabled={disabled} value={value} maxLength={50000} placeholder={tr('아이디어, 참고할 내용, 다음 단계…')} title={tr('Ctrl+V로 파일 붙여넣기')} onPaste={onPaste} onScroll={syncPreview} onChange={event=>onChange(event.target.value)}/>
   {linked&&<div ref={preview} className="memo-link-preview" role="group" aria-label={tr('메모')} onScroll={()=>{const field=input.current,mirror=preview.current;if(field&&mirror){field.scrollTop=mirror.scrollTop;field.scrollLeft=mirror.scrollLeft;}}}>
    {parts.map((part,index)=>part.href?<a key={index} href={part.href} title={part.href} onKeyDown={event=>{if(event.key==='Enter'||event.key===' ')event.stopPropagation();}} onClick={event=>{event.preventDefault();event.stopPropagation();open(part.href!);}}>{part.text}</a>:<span key={index}>{part.text}</span>)}<span aria-hidden="true">{'\u200b'}</span>
   </div>}
  </div>
  {error&&<p className="memo-link-error" role="alert">{error}</p>}
 </div>;
}
