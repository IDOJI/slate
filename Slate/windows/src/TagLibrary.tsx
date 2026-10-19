import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {t as tr} from './i18n';
import {tagCatalog} from './eisenhowerModel';
import type {Snapshot} from './types';
import './tag-library.css';

export function TagLibrary({data,onClose,onSelect,canSelect=true}:{data:Snapshot;onClose:()=>void;onSelect:(tag:string)=>void;canSelect?:boolean}){
 const [query,setQuery]=useState(''),dialog=useRef<HTMLDivElement>(null),search=useRef<HTMLInputElement>(null),dismiss=useRef(onClose);dismiss.current=onClose;
 const tags=tagCatalog(data).filter(t=>(t.name+' '+(t.priority?tr(t.priority.description):'')).toLocaleLowerCase().includes(query.trim().replace(/^#/,'').toLocaleLowerCase()));
 useEffect(()=>{
  const opener=document.activeElement,background=document.querySelector<HTMLElement>('.app-shell'),wasInert=background?.inert??false;
  if(background)background.inert=true;search.current?.focus({preventScroll:true});
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss.current();}else if(!dialog.current?.contains(event.target as Node)){event.stopPropagation();if(event.key==='Tab'){event.preventDefault();search.current?.focus();}}};
  window.addEventListener('keydown',key,true);
  return()=>{window.removeEventListener('keydown',key,true);if(background)background.inert=wasInert;if(opener instanceof HTMLElement&&opener.isConnected)opener.focus({preventScroll:true});};
 },[]);
 return createPortal(<div className="tag-library-overlay" onMouseDown={e=>{if(e.button===0&&e.target===e.currentTarget)onClose();}}><div ref={dialog} className="tag-library" role="dialog" aria-modal="true" aria-label={tr('태그')} onKeyDown={e=>{
  e.stopPropagation();if(e.key==='Tab'){const controls=[...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)')],first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
 }}><header><div><h2>{tr('태그')}</h2><p>{tr('기본 태그는 자동으로 부여되지 않습니다.')}</p></div><button type="button" aria-label={tr('태그 창 닫기')} onClick={onClose}>×</button></header><input ref={search} type="search" aria-label={tr('태그 찾기')} placeholder={tr('태그 찾기')} value={query} onChange={e=>setQuery(e.target.value)}/><div className="tag-library-list">{tags.map(tag=><button type="button" key={tag.name} disabled={!canSelect} className="tag-library-item" style={tag.priority?{'--tag-color':tag.priority.color} as React.CSSProperties:undefined} onClick={()=>{onClose();onSelect(tag.name);}}><span className="tag-library-dot"/><span><strong>#{tag.name}</strong>{tag.priority&&<small>{tr(tag.priority.description)}</small>}</span>{tag.priority&&<em>{tr('기본')}</em>}<b aria-label={tr('할 일 {0}개',tag.count)}>{tag.count}</b></button>)}{!tags.length&&<p className="tag-library-empty">{tr('일치하는 태그가 없습니다.')}</p>}</div><footer>{tr('할 일 제목에 #태그를 입력하면 새 태그가 만들어집니다.')}</footer></div></div>,document.body);
}
