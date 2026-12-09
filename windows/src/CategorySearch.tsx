import {t as tr,localeTag} from './i18n';
import React,{useEffect,useRef,useState} from 'react';
import type {Category} from './types';
import {active} from './domain';
export function CategorySearch({categories,onSelect,onClose,title=tr("카테고리로 이동")}:{title?:string;categories:Category[];onSelect:(id:string)=>void;onClose:()=>void}){
  const [query,setQuery]=useState(''),[index,setIndex]=useState(0),input=useRef<HTMLInputElement>(null);
  const matches=active(categories).filter(c=>c.name.toLocaleLowerCase().includes(query.replace(/^#/,'').toLocaleLowerCase()));
  useEffect(()=>{input.current?.focus();},[]);
  useEffect(()=>{setIndex(0);},[query]);
  useEffect(()=>{document.getElementById(`category-match-${index}`)?.scrollIntoView({block:'nearest'});},[index]);
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="dialog category-switcher" role="dialog" aria-label={title}>
    <div className="dialog-heading"><div><div className="eyebrow">JUMP TO YOUR SPACE</div><h2>{title}</h2></div><button className="icon-button" aria-label={tr("카테고리 검색 닫기")} onClick={onClose}>×</button></div>
    <input ref={input} role="combobox" aria-label={tr("카테고리 검색")} aria-expanded="true" aria-controls="category-search-list" aria-autocomplete="list" aria-activedescendant={matches.length?`category-match-${Math.min(index,matches.length-1)}`:undefined} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("카테고리 이름 입력…")} onKeyDown={e=>{
      if(e.nativeEvent.isComposing||e.keyCode===229){if(e.key==='Enter')e.preventDefault();return;}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();if(matches.length)setIndex(i=>(i+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length);}
      if(e.key==='Enter'&&matches.length){e.preventDefault();e.stopPropagation();onSelect(matches[Math.min(index,matches.length-1)].id);}
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}
    }}/>
    <div id="category-search-list" role="listbox" aria-label={tr("카테고리 검색 결과")}>{matches.map((c,i)=><button id={`category-match-${i}`} role="option" aria-selected={i===index} key={c.id} onMouseEnter={()=>setIndex(i)} onClick={()=>onSelect(c.id)}><span># {c.name}</span><small>{tr("이동 ↵")}</small></button>)}{!matches.length&&<p className="hint">{tr("일치하는 카테고리가 없습니다.")}</p>}</div>
    <p className="hint">{tr("↑ ↓ 선택 · Enter 이동 · Esc 닫기")}</p>
  </div></div>;
}
