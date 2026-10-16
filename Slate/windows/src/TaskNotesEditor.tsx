import {t as tr} from './i18n';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {formatTaskNotes,parseTaskNotes,type TaskNotes} from './subtasks';
import './subtasks.css';
import type {Attachment} from './attachments';
import {AttachmentPreview} from './AttachmentPreview';
import {insertChecklistItem,moveChecklistItem} from './checklistEditing';
import {subtaskLinks} from './subtaskLinks';
import {bridge} from './bridge';

export function TaskNotesEditor({value,disabled,onChange,attachments=[],onAttachment,onDeleteAttachment}:{value:string;disabled:boolean;onChange:(notes:string)=>Promise<void>|void;attachments?:Attachment[];onAttachment?:(file:File,data:string)=>void;onDeleteAttachment?:(id:string)=>void}){
  const [draft,setDraft]=useState(()=>parseTaskNotes(value)),[newTitle,setNewTitle]=useState(''),[insertAt,setInsertAt]=useState<number|null>(null),[saveError,setSaveError]=useState(false),[linkError,setLinkError]=useState('');
  const current=useRef(draft),panel=useRef<HTMLDivElement>(null),composer=useRef<HTMLInputElement>(null),rows=useRef(new Map<string,HTMLInputElement>()),pending=useRef(0),version=useRef(0),dirty=useRef(false);
  const [focusTick,setFocusTick]=useState(0),focusTarget=useRef<string|null>(null);
  const [previewId,setPreviewId]=useState<string|null>(null),preview=attachments.find(item=>item.id===previewId);
  const focusAfterRender=(id:string)=>{focusTarget.current=id;setFocusTick(value=>value+1);};
  useLayoutEffect(()=>{const id=focusTarget.current;if(id){if(id==='composer')composer.current?.focus();else rows.current.get(id)?.focus();focusTarget.current=null;}},[focusTick,draft,insertAt]);
  const focusComposer=(index:number|null=null)=>{setInsertAt(index);focusAfterRender('composer');};
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if(disabled||event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||document.querySelector('.overlay,[role=dialog],[role=menu]'))return;if((event.metaKey||event.ctrlKey)&&event.shiftKey&&event.key.toLowerCase()==='l'){event.preventDefault();event.stopPropagation();if(!event.repeat)focusComposer();}};window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);},[disabled]);
  function navigate(e:React.KeyboardEvent,index:number){
    if(disabled||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||e.altKey||(e.key==='Enter'&&(e.target as HTMLElement).closest('button,a')))return;
    const item=current.current.subtasks[index];if(!item)return;
    if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();e.stopPropagation();if(!e.repeat){const next=moveChecklistItem(current.current,item.id,e.key==='ArrowUp'?-1:1);if(next)save(next);focusAfterRender(item.id);}return;}
    if(e.shiftKey)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat){const item=current.current.subtasks[index];if(item)save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,completed:!x.completed}:x)});}
    }else if(!e.ctrlKey&&!e.metaKey&&e.key==='Enter'){
      e.preventDefault();e.stopPropagation();if(!e.repeat)focusComposer(index+1);
    }else if(!e.ctrlKey&&!e.metaKey&&e.key==='Escape'){
      e.preventDefault();e.stopPropagation();(e.target as HTMLElement).blur();
    }else if(!e.ctrlKey&&!e.metaKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
      e.preventDefault();e.stopPropagation();
      const next=Math.max(0,Math.min(current.current.subtasks.length-1,index+(e.key==='ArrowUp'?-1:1)));
      const item=current.current.subtasks[next];if(item)rows.current.get(item.id)?.focus();
    }
  }
  useEffect(()=>{if(value===formatTaskNotes(current.current)){dirty.current=false;setSaveError(false);}else if(!pending.current&&!dirty.current&&!panel.current?.contains(document.activeElement)){const next=parseTaskNotes(value);current.current=next;setDraft(next);}},[value]);
  function save(next:TaskNotes){current.current=next;setDraft(next);dirty.current=true;const id=++version.current;pending.current++;setSaveError(false);void Promise.resolve().then(()=>onChange(formatTaskNotes(next))).then(()=>{if(id===version.current){dirty.current=false;setSaveError(false);}}).catch(()=>{if(id===version.current)setSaveError(true);}).finally(()=>{pending.current--;});}
  function add(){if(disabled)return;const index=insertAt==null?current.current.subtasks.length:Math.min(insertAt,current.current.subtasks.length),next=insertChecklistItem(current.current,newTitle,index,crypto.randomUUID());if(!next)return;save(next);setNewTitle('');setInsertAt(index+1);focusAfterRender('composer');}
  function paste(e:React.ClipboardEvent){const file=Array.from(e.clipboardData.files)[0];if(!file||!onAttachment||disabled)return;if(file.size>10*1024*1024){e.preventDefault();return;}e.preventDefault();const reader=new FileReader();reader.onload=()=>onAttachment(file,String(reader.result));reader.readAsDataURL(file);}
  return <div ref={panel} className="task-notes-editor">
    <label className="notes-label">{tr("메모")}<textarea aria-label={tr("메모")} disabled={disabled} value={draft.memo} maxLength={50000} placeholder={tr("아이디어, 참고할 내용, 다음 단계…")} title={tr("Ctrl+V로 파일 붙여넣기")} onPaste={paste} onChange={e=>save({...current.current,memo:e.target.value})}/></label>
    {attachments.length>0&&<div className="task-attachments"><strong>{tr("첨부파일")}</strong>{attachments.map(a=><div className="task-attachment" key={a.id}>{a.mime.startsWith('image/')?<button type="button" className="task-attachment-open" aria-label={tr('{0} 미리보기',a.name)} title={tr('{0} 미리보기',a.name)} onClick={()=>setPreviewId(a.id)}><img src={a.data} alt=""/><span>{a.name}</span></button>:<span>{a.name}</span>}{onDeleteAttachment&&<button type="button" aria-label={tr("{0} 삭제", a.name)} onClick={()=>onDeleteAttachment(a.id)}>×</button>}</div>)}</div>}
    {preview&&<AttachmentPreview key={preview.id} item={preview} onClose={()=>setPreviewId(null)}/>}
    <section className="subtasks" aria-label={tr("하위 할 일")} onKeyDown={e=>{
      if(disabled||e.defaultPrevented||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||e.altKey||e.shiftKey||!(e.ctrlKey||e.metaKey)||(e.key.toLowerCase()!=='n'&&e.code!=='KeyN'))return;
      e.preventDefault();e.stopPropagation();if(e.repeat)return;
      const row=(e.target as HTMLElement).closest<HTMLElement>('[data-subtask-id]'),index=row?current.current.subtasks.findIndex(item=>item.id===row.dataset.subtaskId):-1;
      if(index>=0)focusComposer(index+1);
      else if((e.target as HTMLElement).closest('.subtask-add')){if(newTitle.trim())add();else focusComposer(insertAt);}
      else focusComposer();
    }}>
      <ul>{draft.subtasks.map((item,index)=>{const parts=subtaskLinks(item.title),linked=parts.some(part=>part.href);return <React.Fragment key={item.id}>{!disabled&&insertAt===index&&composerRow()}<li className={item.completed?'subtask-completed':''} data-subtask-id={item.id} onKeyDown={e=>navigate(e,index)}>
        <input type="checkbox" aria-label={tr("{0} 완료", item.title||tr("하위 할 일"))} checked={item.completed} disabled={disabled} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,completed:e.target.checked}:x)})}/>
        <div className={`subtask-title-field ${linked?'has-links':''}`}><input ref={node=>{if(node)rows.current.set(item.id,node);else rows.current.delete(item.id);}} aria-label={tr("하위 할 일 {0} 제목", index+1)} value={item.title} maxLength={500} disabled={disabled} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,title:e.target.value}:x)})}/>{linked&&<div className="subtask-link-text" onClick={e=>{if(!(e.target as HTMLElement).closest('a'))rows.current.get(item.id)?.focus();}}>{parts.map((part,i)=>part.href?<a key={i} href={part.href} title={part.href} onKeyDown={e=>{if(e.key==='Enter')e.stopPropagation();}} onClick={e=>{e.preventDefault();e.stopPropagation();setLinkError('');void bridge('shell.openUrl',{url:part.href}).catch(()=>setLinkError(tr('링크를 열지 못했습니다. 다시 시도해 주세요.')));}}>{part.text}</a>:<React.Fragment key={i}>{part.text}</React.Fragment>)}</div>}</div>
        {linked&&!disabled&&<button type="button" className="subtask-edit" aria-label={tr('하위 할 일 {0} 수정',index+1)} title={tr('수정')} onClick={()=>rows.current.get(item.id)?.focus()}>✎</button>}
        <button type="button" className="subtask-remove" aria-label={tr("하위 할 일 {0} 제거", index+1)} disabled={disabled} onClick={()=>save({...current.current,subtasks:current.current.subtasks.filter(x=>x.id!==item.id)})}>×</button>
      </li></React.Fragment>;})}{!disabled&&(insertAt==null||insertAt>=draft.subtasks.length)&&composerRow()}</ul>
      {linkError&&<p className="subtask-link-error" role="alert">{linkError}</p>}
      {saveError&&<button className="checklist-retry" onClick={()=>save(current.current)}>{tr('저장하지 못했습니다. 다시 저장')}</button>}
    </section>
  </div>;
  function composerRow(){return <li className="subtask-add" key="composer"><span aria-hidden="true">＋</span><input ref={composer} aria-label={tr("새 하위 할 일")} placeholder={tr("하위 할 일 추가…")} value={newTitle} maxLength={500} disabled={draft.subtasks.length>=100} onChange={e=>setNewTitle(e.target.value)} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;if(e.key==='Enter'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopPropagation();if(!e.repeat)add();}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setNewTitle('');setInsertAt(null);composer.current?.blur();}else if(e.key==='ArrowUp'&&!newTitle){e.preventDefault();e.stopPropagation();const item=current.current.subtasks[(insertAt??current.current.subtasks.length)-1];if(item)rows.current.get(item.id)?.focus();}}}/>{!!newTitle.trim()&&<button type="button" className="subtask-submit" aria-label={tr('하위 할 일 추가')} disabled={draft.subtasks.length>=100} onClick={add} title={tr('Enter로 추가')}>↵</button>}</li>;}
}
