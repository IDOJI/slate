import {tagName,tagIdentity} from './tagNames';
import {t as tr,localeTag} from './i18n';
import React,{useEffect,useRef,useState} from 'react';
import type {Category} from './types';
import {active,addDays} from './domain';
import {categoryInputToken,parseQuickInput,quickInputTokenAtCaret} from './quickInput';

type Props={value:string;onChange:(value:string)=>void;onSubmit:()=>void;onCancel:()=>void;onToggleComplete?:()=>void;categories:Category[];knownTags?:string[];today:string;saving:boolean;enterSubmits?:boolean;mode?:'create'|'edit';context:{categoryId:string;scheduledDate?:string|null;deadlineDate?:string|null;ddayEnabled?:boolean;completedAt?:string|null}};
export function QuickTaskInput({value,onChange,onSubmit,onCancel,onToggleComplete,categories,knownTags=[],today,saving,context,enterSubmits=false,mode='create'}:Props){
  const input=useRef<HTMLInputElement>(null),[caret,setCaret]=useState(value.length),[index,setIndex]=useState(0),[dismissed,setDismissed]=useState(false);
  const token=quickInputTokenAtCaret(value,caret),parsed=parseQuickInput(value,categories,today);
  const live=active(categories);
  const newName=token?.prefix==='##'?parseQuickInput(tr("미리보기 {0}", value.slice(token.start,token.end)),categories,today).newCategoryName:null;
  const existingChoices=token?.prefix==='##'?live.filter(c=>c.name.toLocaleLowerCase().includes(token.query.replace(/^"/,'').toLocaleLowerCase())).map(c=>({id:c.id,label:c.name,detail:live.filter(other=>other.name===c.name).length>1?tr("카테고리 · {0}", c.id.slice(-6)):tr("카테고리"),insert:categoryInputToken(c,categories)})):[];
  const tagChoices=token?.prefix==='#'?knownTags.filter(name=>tagIdentity(name).includes(tagIdentity(token.query))).map(name=>({id:'tag:'+name,label:name,detail:tr('태그'),insert:'#'+name})):[];
  const proposedTag=token?.prefix==='#'?tagName(token.query):null;
  const choices=token?.prefix==='#'?[...tagChoices,...(proposedTag&&!knownTags.some(name=>tagIdentity(name)===tagIdentity(proposedTag))?[{id:'new-tag',label:proposedTag,detail:tr('새 태그'),insert:'#'+proposedTag}]:[])]:token?.prefix==='##'?[...(newName?[{id:'create-new-category',label:newName,detail:tr("새 카테고리 만들기"),insert:categoryInputToken({id:'new-preview',name:newName,sortKey:'',createdAt:'',updatedAt:'',deletedAt:null},categories)}]:[]),...existingChoices]:
    token?.prefix==='@'?[{id:'today',label:tr("오늘"),detail:today,insert:'@오늘'},{id:'tomorrow',label:tr("내일"),detail:addDays(today,1),insert:'@내일'},{id:'after',label:tr("모레"),detail:addDays(today,2),insert:'@모레'}].filter(c=>c.label.toLocaleLowerCase().includes(token.query.toLocaleLowerCase())||c.insert.slice(1).includes(token.query)):
    token?.prefix==='$'?[7,14,30,60,90].map(n=>({id:String(n),label:`D-${n}`,detail:addDays(today,n),insert:`$${n}`})).filter(c=>c.insert.slice(1).startsWith(token.query)):[];
  const open=!saving&&!!token&&!dismissed&&choices.length>0;
  useEffect(()=>{setIndex(0);setDismissed(false);},[token?.start,token?.query,token?.prefix]);
  useEffect(()=>{if(open)document.getElementById(`quick-choice-${index}`)?.scrollIntoView({block:'nearest'});},[open,index]);
  const choose=(choice:typeof choices[number])=>{
    if(!token)return;const next=value.slice(0,token.start)+choice.insert+' '+value.slice(token.end);
    const position=token.start+choice.insert.length+1;onChange(next);setCaret(position);setDismissed(true);
    requestAnimationFrame(()=>{input.current?.focus();input.current?.setSelectionRange(position,position);});
  };
  const composing=(e:React.KeyboardEvent)=>e.nativeEvent.isComposing||e.keyCode===229;
  const submit=(e:React.FormEvent)=>{e.preventDefault();if(!saving&&parsed.title.trim()&&!parsed.errors.length)onSubmit();};
  const category=live.find(c=>c.id===(parsed.categoryId??context.categoryId));
  const planned=parsed.scheduledDate??context.scheduledDate,deadline=parsed.deadlineDate??context.deadlineDate;
  return <div className={`quick-composer ${mode==='edit'?'inline-task-editor':''}`}>
    <form className="draft-row" onSubmit={submit}>
      {mode==='edit'&&onToggleComplete?<button type="button" role="checkbox" aria-checked={!!context.completedAt} aria-label={context.completedAt?tr("할 일 완료 해제"):tr("할 일 완료")} className={`check-circle ${context.completedAt?'checked':''}`} disabled={saving||!parsed.title.trim()||parsed.errors.length>0} onClick={onToggleComplete}>{context.completedAt&&<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 12 4 4L19 6"/></svg>}</button>:<span className="check-circle" aria-hidden="true"/>}
      <input ref={input} autoFocus disabled={saving} role="combobox" aria-label={mode==='edit'?tr("할 일 바로 수정"):tr("새 할 일 제목")} aria-expanded={open} aria-controls={open?'quick-input-options':undefined} aria-autocomplete="list" aria-activedescendant={open?`quick-choice-${Math.min(index,choices.length-1)}`:undefined} placeholder={tr("할 일 #태그 @오늘 $30")} value={value} maxLength={2000}
        onChange={e=>{onChange(e.target.value);setCaret(e.target.selectionStart??e.target.value.length);}}
        onClick={e=>setCaret(e.currentTarget.selectionStart??value.length)}
        onKeyUp={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))setCaret(e.currentTarget.selectionStart??value.length);}}
        onKeyDown={e=>{
          if(composing(e)){if(e.key==='Enter')e.preventDefault();return;}
          if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setDismissed(true);return;}
          if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onCancel();return;}
          if(open&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();e.stopPropagation();setIndex(i=>(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length);return;}
          if(open&&((e.key==='Enter'&&!enterSubmits)||e.key==='Tab')&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopPropagation();choose(choices[Math.min(index,choices.length-1)]);return;}
          if(e.key==='Enter'&&(enterSubmits||e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();if(!saving&&parsed.title.trim()&&!parsed.errors.length)onSubmit();}
        }}/>
      <button type="submit" className="mini primary" disabled={saving||!parsed.title.trim()||parsed.errors.length>0}>{mode==='edit'?tr("저장 ↵"):tr("추가 ↵")}</button>
      <button type="button" className="icon-button" aria-label={mode==='edit'?tr("할 일 수정 취소"):tr("새 할 일 취소")} disabled={saving} onClick={onCancel}>×</button>
    </form>
    {open&&<div className="input-suggestions" role="listbox" id="quick-input-options" aria-label={token?.prefix==='#'?tr('태그 자동완성'):token?.prefix==='##'?tr("카테고리 자동완성"):token?.prefix==='@'?tr("예정일 자동완성"):tr("D-Day 자동완성")}>
      {choices.map((choice,i)=><button type="button" role="option" id={`quick-choice-${i}`} aria-selected={i===index} key={choice.id} onMouseDown={e=>e.preventDefault()} onMouseEnter={()=>setIndex(i)} onClick={()=>choose(choice)}><span>{token?.prefix} {choice.label}</span><small>{choice.detail}</small></button>)}
      <div className="suggestions-hint">{enterSubmits?tr('↑ ↓ 선택 · Tab 적용 · Enter 추가'): <>{tr("↑ ↓ 선택 · Enter / Tab 적용 · Ctrl Enter ")}{mode==='edit'?tr("수정 저장"):tr("바로 추가")}</>}</div>
    </div>}
    <div className="quick-preview" aria-live="polite"><span className="quick-chip">## {parsed.newCategoryName??category?.name??tr("수집함")}{parsed.newCategoryName&&tr(" · 새로 만들기")}</span>{parsed.tags.map(tag=><span className="quick-chip quick-tag" key={tag}>#{tag}</span>)}{planned&&<span className="quick-chip">{tr("예정 ")}{planned}</span>}{deadline&&(parsed.ddayEnabled||context.ddayEnabled)&&<span className="quick-chip dday-chip">D-Day {deadline}</span>}{parsed.tokens.length>0&&parsed.title.trim()&&<span className="clean-title">{tr("제목: ")}{parsed.title}</span>}</div>
    {!!value&&parsed.errors.length>0&&(!open||enterSubmits)&&<div className="quick-errors" role="alert">{parsed.errors.map(message=>tr(message)).join(' ')}</div>}
    {!value&&<p className="quick-help">{tr("#태그 · ##카테고리 · @오늘 예정일 · $30 D-Day")}</p>}
    {mode==='edit'&&<p className="quick-help">{tr("Enter 저장 · Esc 취소 · #태그 추가 / ##카테고리 / @예정일 / $D-Day")}</p>}
  </div>;
}
