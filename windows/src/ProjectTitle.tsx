import React,{useRef,useState} from 'react';
import {t as tr} from './i18n';

type Props={name:string;onSave:(name:string,expected:string)=>Promise<void>};
export function ProjectTitle({name,onSave}:Props){
 const [editing,setEditing]=useState(false),[value,setValue]=useState(name),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const expected=useRef(name),pending=useRef(false),cancelled=useRef(false);
 const begin=()=>{if(pending.current)return;expected.current=name;cancelled.current=false;setValue(name);setError('');setEditing(true);};
 const cancel=()=>{if(pending.current)return;cancelled.current=true;setEditing(false);setError('');};
 const save=async()=>{
  if(cancelled.current||pending.current)return;
  if(value===expected.current){setEditing(false);return;}
  pending.current=true;setBusy(true);setError('');
  try{await onSave(value,expected.current);setEditing(false);}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}
  finally{pending.current=false;setBusy(false);}
 };
 if(!editing)return <button type="button" className="rename-category-title" aria-label={tr('{0} 이름 변경',name)} title={tr('더블클릭하여 카테고리 이름 변경')} onDoubleClick={begin} onClick={event=>{if(event.detail===0)begin();}}>{name}<span className="title-edit-symbol" aria-hidden="true">✎</span></button>;
 return <span className="project-title-edit"><input autoFocus aria-label={tr('카테고리 이름')} value={value} maxLength={160} disabled={busy} onFocus={event=>event.currentTarget.select()} onChange={event=>{setValue(event.target.value);setError('');}} onBlur={()=>void save()} onKeyDown={event=>{if(event.nativeEvent.isComposing||event.keyCode===229)return;if(event.key==='Enter'){event.preventDefault();event.stopPropagation();void save();}else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel();}}}/>{error&&<span className="project-title-error" role="alert">{tr(error)}</span>}</span>;
}
