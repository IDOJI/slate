import {useEffect,useId,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {normalizeOrganizationName} from './organizationModel';
import {t as tr} from './i18n';
import './organization-search.css';

export type OrganizationOption={value:string;label:string;style?:CSSProperties};
export function matchingOrganizationOptions(options:OrganizationOption[],query:string){
 const key=normalizeOrganizationName(query);return key?options.filter(option=>normalizeOrganizationName(option.label).includes(key)):options;
}
export function SearchableOrganizationField({label,placeholder,value,options,onSelect,disabled=false,busy=false,style,previewLabel,onCreate,canCreate}:{label:string;placeholder:string;value:string;options:OrganizationOption[];onSelect:(value:string)=>void;disabled?:boolean;busy?:boolean;style?:CSSProperties;previewLabel?:string;onCreate?:(name:string)=>void;canCreate?:(name:string)=>boolean}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[index,setIndex]=useState(0),[placement,setPlacement]=useState<CSSProperties>({}),input=useRef<HTMLInputElement>(null),popup=useRef<HTMLDivElement>(null),id=useId();
 const selected=options.find(option=>option.value===value),candidate=query.trim(),createOption:OrganizationOption|null=onCreate&&candidate&&(!canCreate||canCreate(candidate))?{value:'__slate_create_option__',label:tr('새 그룹 만들기: {0}',candidate)}:null,matches=[...matchingOrganizationOptions(options,query),...(createOption?[createOption]:[])],active=Math.min(index,Math.max(0,matches.length-1)),locked=disabled||busy;
 const close=()=>{setOpen(false);setQuery('');};
 function show(){if(locked)return;setQuery('');setIndex(Math.max(0,options.findIndex(option=>option.value===value)));setOpen(true);}
 function choose(option:OrganizationOption){if(locked)return;const create=option===createOption,name=candidate;close();if(create)onCreate?.(name);else onSelect(option.value);}
 useEffect(()=>{if(locked)close();},[locked]);
 useLayoutEffect(()=>{
  if(!open)return;
  const position=()=>{const box=input.current!.getBoundingClientRect(),below=innerHeight-box.bottom-12,above=box.top-12,up=below<160&&above>below,height=Math.max(64,Math.min(240,up?above:below));setPlacement({left:Math.max(8,Math.min(box.left,innerWidth-box.width-8)),width:Math.min(box.width,innerWidth-16),maxHeight:height,...(up?{bottom:innerHeight-box.top+4}:{top:box.bottom+4})});};
  position();const outside=(event:PointerEvent)=>{if(!input.current?.parentElement?.contains(event.target as Node)&&!popup.current?.contains(event.target as Node))close();};
  window.addEventListener('resize',position);window.addEventListener('scroll',position,true);window.addEventListener('pointerdown',outside,true);
  return()=>{window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);window.removeEventListener('pointerdown',outside,true);};
 },[open]);
 useEffect(()=>{if(open)popup.current?.querySelector<HTMLElement>(`[data-option-index="${active}"]`)?.scrollIntoView({block:'nearest'});},[open,active,query]);
 return <div className="organization-search-field" aria-busy={busy}><input ref={input} className="organization-search-input" role="combobox" type="text" aria-label={label} aria-expanded={open} aria-controls={open?id:undefined} aria-autocomplete="list" aria-activedescendant={open&&matches.length?`${id}-${active}`:undefined} aria-disabled={locked} disabled={disabled} readOnly={busy} autoComplete="off" spellCheck={false} placeholder={placeholder} style={style} value={open?query:previewLabel??selected?.label??''} onFocus={show} onClick={()=>{if(!open)show();}} onBlur={close} onChange={event=>{if(locked)return;setOpen(true);setQuery(event.target.value);setIndex(0);}} onKeyDown={event=>{
  if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;
  if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();close();return;}
  if(event.key==='Tab'){close();return;}
  if(locked)return;
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();event.stopPropagation();if(!open)show();else if(matches.length)setIndex((active+(event.key==='ArrowDown'?1:-1)+matches.length)%matches.length);return;}
  if(open&&(event.key==='Home'||event.key==='End')){event.preventDefault();event.stopPropagation();setIndex(event.key==='Home'?0:Math.max(0,matches.length-1));return;}
  if(open&&event.key==='Enter'){event.preventDefault();event.stopPropagation();if(!event.repeat&&matches[active])choose(matches[active]);}
 }}/><span className="organization-search-chevron" aria-hidden="true">⌕</span>{open&&createPortal(<div ref={popup} id={id} role="listbox" aria-label={tr('{0} 검색 결과',label)} className="organization-search-results" style={placement} onMouseDown={event=>event.preventDefault()}>{matches.map((option,i)=><button type="button" role="option" aria-selected={i===active} tabIndex={-1} id={`${id}-${i}`} data-option-index={i} key={option.value} style={option.style} onMouseEnter={()=>setIndex(i)} onClick={()=>choose(option)}><span>{option.label}</span>{option.value===value&&<span aria-hidden="true">✓</span>}</button>)}{!matches.length&&<p role="status">{tr('일치하는 결과가 없습니다.')}</p>}</div>,document.body)}</div>;
}
