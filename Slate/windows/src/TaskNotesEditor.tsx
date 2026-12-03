import {TaskTags} from './TaskTags';
import {tagName,tagIdentity,uniqueTags} from './tagNames';
import {t as tr} from './i18n';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {formatTaskNotes,parseTaskNotes,setSubtaskCompleted,type TaskNotes} from './subtasks';
import './subtasks.css';
import {canPreviewAttachment,isPdfAttachment,type Attachment} from './attachments';
import {AttachmentPreview} from './AttachmentPreview';
import {MemoEditor} from './MemoEditor';
import {insertChecklistItem,insertChecklistItems,moveChecklistItem,placeChecklistItems} from './checklistEditing';
import {subtaskLinks} from './subtaskLinks';
import {bridge} from './bridge';
import {ChecklistRows} from './ChecklistRows';
import type {ChecklistDestination, ChecklistTransfer} from './checklistTransfer';

function ChecklistText({inputRef,...props}:React.TextareaHTMLAttributes<HTMLTextAreaElement>&{inputRef:(node:HTMLTextAreaElement|null)=>void}){
 const element=useRef<HTMLTextAreaElement>(null);
 useLayoutEffect(()=>{const node=element.current;if(node){node.style.height='0px';node.style.height=node.scrollHeight+'px';}},[props.value]);
 useLayoutEffect(()=>{const node=element.current;if(!node)return;let width=node.getBoundingClientRect().width;const observer=new ResizeObserver(()=>{const next=node.getBoundingClientRect().width;if(Math.abs(next-width)<.5)return;width=next;node.style.height='0px';node.style.height=node.scrollHeight+'px';});observer.observe(node);return()=>observer.disconnect();},[]);
 return <textarea {...props} rows={1} ref={node=>{element.current=node;inputRef(node);}}/>;
}

export function TaskNotesEditor({value,disabled,onChange,attachments=[],onAttachment,onDeleteAttachment,destinations=[],onTransfer}:{destinations?:ChecklistDestination[];onTransfer?:ChecklistTransfer;value:string;disabled:boolean;onChange:(notes:string,expectedNotes?:string)=>Promise<void>|void;attachments?:Attachment[];onAttachment?:(file:File,data:string)=>Promise<void>|void;onDeleteAttachment?:(id:string)=>void}){
  const [newTag,setNewTag]=useState(''),[tagError,setTagError]=useState('');
  const [draft,setDraft]=useState(()=>parseTaskNotes(value)),[newTitle,setNewTitle]=useState(''),[saveError,setSaveError]=useState(false),[linkError,setLinkError]=useState(''),[entryError,setEntryError]=useState('');
  const [transferring,setTransferring]=useState(false);
  const lastSave=useRef(Promise.resolve());
  const committedNotes=useRef(value),submittedNotes=useRef(value);
  const current=useRef(draft),panel=useRef<HTMLDivElement>(null),composer=useRef<HTMLTextAreaElement>(null),rows=useRef(new Map<string,HTMLTextAreaElement>()),pending=useRef(0),version=useRef(0),dirty=useRef(false),newTitleRef=useRef('');
  const [focusTick,setFocusTick]=useState(0),focusTarget=useRef<string|null>(null),focusEnd=useRef(false);
  const [previewId,setPreviewId]=useState<string|null>(null),preview=attachments.find(item=>item.id===previewId);
  const [attachmentError,setAttachmentError]=useState(''),[attaching,setAttaching]=useState(0),attachmentQueue=useRef(Promise.resolve());
  const focusAfterRender=(id:string,end=false)=>{focusTarget.current=id;focusEnd.current=end;setFocusTick(value=>value+1);};
  useLayoutEffect(()=>{const id=focusTarget.current;if(id){const node=id==='composer'?composer.current:rows.current.get(id);node?.focus();if(node&&focusEnd.current)node.setSelectionRange(node.value.length,node.value.length);focusTarget.current=null;}},[focusTick,draft]);
  const updateNewTitle=(title:string)=>{newTitleRef.current=title;setNewTitle(title);setEntryError('');};
  const focusComposer=()=>focusAfterRender('composer');
  const modifier=typeof window!=='undefined'&&window.webkit?.messageHandlers?.slate?'⌘':'Ctrl';
  function move(id:string,direction:-1|1){
    if(disabled)return;
    const composing=!!newTitleRef.current&&document.activeElement===composer.current;
    const next=moveChecklistItem(current.current,id,direction);if(!next)return;
    save(next);focusAfterRender(composing?'composer':id);
  }
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if(disabled||event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||document.querySelector('.overlay,[role=dialog],[role=menu]'))return;if((event.metaKey||event.ctrlKey)&&event.shiftKey&&event.key.toLowerCase()==='l'){event.preventDefault();event.stopPropagation();if(!event.repeat)focusComposer();}};window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);},[disabled]);
  function navigate(e:React.KeyboardEvent,index:number){
    if(disabled||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||e.altKey||(e.key==='Enter'&&(e.target as HTMLElement).closest('button,a')))return;
    const item=current.current.subtasks[index];if(!item)return;
    if((e.ctrlKey||e.metaKey)&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();e.stopPropagation();if(!e.repeat)move(item.id,e.key==='ArrowUp'?-1:1);return;}
    if(e.shiftKey)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat){const item=current.current.subtasks[index];if(item)save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?setSubtaskCompleted(x,!x.completed):x)});}
    }else if(!e.ctrlKey&&!e.metaKey&&e.key==='Enter'){
      e.preventDefault();e.stopPropagation();if(!e.repeat)focusComposer();
    }else if(!e.ctrlKey&&!e.metaKey&&e.key==='Escape'){
      e.preventDefault();e.stopPropagation();(e.target as HTMLElement).blur();
    }else if(!e.ctrlKey&&!e.metaKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
      const target=e.target as HTMLElement;if(target instanceof HTMLTextAreaElement){
        const style=getComputedStyle(target),singleLine=target.scrollHeight<=parseFloat(style.lineHeight)+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+2;
        if(!singleLine&&(e.key==='ArrowUp'?target.selectionStart!==0:target.selectionEnd!==target.value.length))return;
      }
      e.preventDefault();e.stopPropagation();
      const next=Math.max(0,Math.min(current.current.subtasks.length-1,index+(e.key==='ArrowUp'?-1:1)));
      const item=current.current.subtasks[next];if(item)rows.current.get(item.id)?.focus();
    }
  }
  useEffect(()=>{if(value===formatTaskNotes(current.current)){committedNotes.current=value;dirty.current=false;setSaveError(false);}else if(!pending.current&&!dirty.current&&(!panel.current?.contains(document.activeElement)||current.current.subtasks.some(item=>item.studyCheck))){const next=parseTaskNotes(value);committedNotes.current=value;submittedNotes.current=value;current.current=next;setDraft(next);}},[value]);
  function save(next:TaskNotes){const expected=pending.current?submittedNotes.current:committedNotes.current,serialized=formatTaskNotes(next);submittedNotes.current=serialized;current.current=next;setDraft(next);dirty.current=true;const id=++version.current;pending.current++;setSaveError(false);lastSave.current=Promise.resolve().then(()=>onChange(serialized,expected)).then(()=>{committedNotes.current=serialized;if(id===version.current){dirty.current=false;setSaveError(false);}}).catch(()=>{if(id===version.current)setSaveError(true);}).finally(()=>{pending.current--;});}
  async function transfer(ids:string[],target:string) {
    if(!onTransfer)return;
    setTransferring(true);
    try {
      await lastSave.current;
      if(dirty.current)throw Error('변경 내용을 먼저 저장해 주세요.');
      const notes=await onTransfer(ids,target,committedNotes.current);
      committedNotes.current=notes; submittedNotes.current=notes;
      current.current=parseTaskNotes(notes); setDraft(current.current);
    } finally {setTransferring(false);}
  }
  function addTag(){const values=newTag.trim().split(/\s+/u),tags=values.map(tagName);if(!newTag.trim())return;if(tags.some(t=>!t)){setTagError(tr('태그는 공백 없이 글자·숫자·밑줄·하이픈으로 1~64자까지 입력해 주세요.'));return;}save({...current.current,tags:uniqueTags([...(current.current.tags??[]),...tags as string[]])});setNewTag('');setTagError('');}
  function add(continueEntry=true){
    if(disabled)return false;
    const index=current.current.subtasks.length,next=insertChecklistItem(current.current,newTitleRef.current,index,crypto.randomUUID());if(!next)return false;
    // Clear synchronously: a blur during the subsequent DOM move must not submit twice.
    updateNewTitle('');save(next);if(continueEntry)focusAfterRender(next.subtasks.length<100?'composer':next.subtasks[index].id);return true;
  }
  function pasteChecklist(event:React.ClipboardEvent<HTMLTextAreaElement>,itemId?:string){
    if(disabled||event.clipboardData.files.length)return;
    const text=event.clipboardData.getData('text/plain');if(!/[\r\n]/.test(text))return;
    event.preventDefault();const node=event.currentTarget,titles=(node.value.slice(0,node.selectionStart)+text+node.value.slice(node.selectionEnd)).split(/\r\n?|\n/).map(title=>title.trim()).filter(Boolean);
    if(!titles.length)return;
    const rowIndex=itemId?current.current.subtasks.findIndex(item=>item.id===itemId):-1;
    const index=rowIndex>=0?rowIndex+1:current.current.subtasks.length,first=titles[0];
    const before=rowIndex>=0?{...current.current,subtasks:current.current.subtasks.map(item=>item.id===itemId?{...item,title:first}:item)}:current.current;
    const additions=rowIndex>=0?titles.slice(1):titles,ids=additions.map(()=>crypto.randomUUID());
    const next=first.length<=500?(additions.length?insertChecklistItems(before,additions,index,ids):before):null;
    if(!next){setEntryError(tr('하위 할 일은 총 100개, 항목당 500자까지 입력할 수 있어요.'));return;}
    if(rowIndex<0)updateNewTitle('');else setEntryError('');
    save(next);focusAfterRender(ids.at(-1)??itemId??'composer',true);
  }
  function paste(e:React.ClipboardEvent,attachmentOnly=false){
    if(!onAttachment||disabled)return;const files=Array.from(e.clipboardData.files);
    if(!files.length){if(attachmentOnly){e.preventDefault();setAttachmentError(tr('파일이나 이미지를 복사한 뒤 여기에 붙여넣으세요.'));}return;}
    e.preventDefault();setAttachmentError('');setAttaching(count=>count+1);
    const append=onAttachment;
    attachmentQueue.current=attachmentQueue.current.then(async()=>{
      const errors:string[]=[];
      try{for(const file of files){
        if(file.size>10*1024*1024){errors.push(tr('{0}: 파일당 10MB까지 첨부할 수 있습니다.',file.name));continue;}
        try{const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Invalid attachment'));reader.onerror=reader.onabort=()=>reject(new Error('Attachment read failed'));reader.readAsDataURL(file);});await append(file,data);}
        catch{errors.push(tr('{0}: 첨부파일을 읽거나 저장하지 못했습니다.',file.name));}
      }}finally{if(errors.length)setAttachmentError(errors.join('\n'));setAttaching(count=>count-1);}
    });
  }
  return <div ref={panel} className="task-notes-editor" inert={transferring || undefined}>
    <div className="tag-editor"><TaskTags tags={draft.tags??[]} disabled={disabled} onRemove={disabled?undefined:tag=>save({...current.current,tags:(current.current.tags??[]).filter(t=>tagIdentity(t)!==tagIdentity(tag))})}/>{!disabled&&<div className="tag-add"><span aria-hidden="true">#</span><input aria-label={tr('태그 추가')} placeholder={tr('태그 추가…')} value={newTag} maxLength={1000} onChange={e=>{setNewTag(e.target.value);setTagError('');}} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();e.stopPropagation();addTag();}}}/><button type="button" disabled={!newTag.trim()} onClick={addTag}>{tr('추가')}</button></div>}{tagError&&<p className="tag-error" role="alert">{tagError}</p>}</div>
    <MemoEditor value={draft.memo} disabled={disabled} onPaste={event=>paste(event)} onChange={memo=>save({...current.current,memo})}/>
    {(attachments.length>0||(!disabled&&onAttachment))&&<div className="task-attachments">{attachments.length>0&&<strong>{tr("첨부파일")}</strong>}{attachments.map(a=><div className="task-attachment" key={a.id}>{canPreviewAttachment(a)?<button type="button" className="task-attachment-open" aria-label={tr('{0} 미리보기',a.name)} title={tr('{0} 미리보기',a.name)} onClick={()=>setPreviewId(a.id)}><>{isPdfAttachment(a)?<b className="task-attachment-pdf">PDF</b>:<img src={a.data} alt=""/>}<span>{a.name}</span></></button>:<span>{a.name}</span>}{onDeleteAttachment&&<button type="button" aria-label={tr("{0} 삭제", a.name)} onClick={()=>onDeleteAttachment(a.id)}>×</button>}</div>)}{!disabled&&onAttachment&&<div className="attachment-add" aria-busy={attaching>0}><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m21 11-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.9-2.9l8.5-8.5"/></svg></span><input aria-label={tr('첨부 파일 추가')} placeholder={tr('첨부 파일 추가…')} title={tr('파일이나 이미지를 복사한 뒤 여기에 붙여넣으세요.')} value="" onChange={()=>{}} autoComplete="off" spellCheck={false} onPaste={event=>paste(event,true)}/></div>}{attaching>0&&<small className="attachment-paste-status" role="status">{tr('첨부 중…')}</small>}{attachmentError&&<p className="attachment-paste-error" role="alert">{attachmentError}</p>}</div>}
    {preview&&<AttachmentPreview key={preview.id} item={preview} onClose={()=>setPreviewId(null)}/>}
    <section className="subtasks" aria-label={tr("하위 할 일")} onKeyDown={e=>{
      if(disabled||e.defaultPrevented||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||e.altKey||e.shiftKey||!(e.ctrlKey||e.metaKey)||(e.key.toLowerCase()!=='n'&&e.code!=='KeyN'))return;
      e.preventDefault();e.stopPropagation();if(e.repeat)return;
      if((e.target as HTMLElement).closest('.subtask-add')){if(newTitleRef.current.trim())add();else focusComposer();}
      else focusComposer();
    }}>
      <ChecklistRows items={draft.subtasks} disabled={disabled} destinations={destinations} onTransfer={onTransfer?transfer:undefined}
        onToggleGroup={ids=>{
          const group=new Set(ids),notes=current.current;
          const complete=notes.subtasks.some(item=>group.has(item.id)&&!item.completed);
          save({...notes,subtasks:notes.subtasks.map(item=>group.has(item.id)?setSubtaskCompleted(item,complete):item)});
        }}
        navigate={navigate} onPlace={(ids,boundary)=>{const next=placeChecklistItems(current.current,ids,boundary);if(next)save(next);}}
        composer={!disabled&&composerRow()}>
        {(item,index)=>{const parts=subtaskLinks(item.title),linked=parts.some(part=>part.href);return <>
        <input type="checkbox" aria-label={tr("{0} 완료", item.title||tr("하위 할 일"))} checked={item.completed} disabled={disabled} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?setSubtaskCompleted(x,e.target.checked):x)})}/>
        {item.studyCheck?.status==='skipped'&&item.completed&&<small className="study-skipped">{tr('해당 없음')}</small>}
        <div className={`subtask-title-field ${linked?'has-links':''}`}><ChecklistText inputRef={node=>{if(node)rows.current.set(item.id,node);else rows.current.delete(item.id);}} aria-label={tr("하위 할 일 {0} 제목", index+1)} value={item.title} maxLength={500} disabled={disabled} onPaste={event=>pasteChecklist(event,item.id)} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,title:e.target.value}:x)})}/>{linked&&<div className="subtask-link-text" onClick={e=>{if(!(e.target as HTMLElement).closest('a'))rows.current.get(item.id)?.focus();}}>{parts.map((part,i)=>part.href?<a key={i} href={part.href} title={part.href} onKeyDown={e=>{if(e.key==='Enter')e.stopPropagation();}} onClick={e=>{e.preventDefault();e.stopPropagation();setLinkError('');void bridge('shell.openUrl',{url:part.href}).catch(()=>setLinkError(tr('링크를 열지 못했습니다. 다시 시도해 주세요.')));}}>{part.text}</a>:<React.Fragment key={i}>{part.text}</React.Fragment>)}</div>}</div>
        {linked&&!disabled&&<button type="button" className="subtask-edit" aria-label={tr('하위 할 일 {0} 수정',index+1)} title={tr('수정')} onClick={()=>rows.current.get(item.id)?.focus()}>✎</button>}
        {!disabled&&<span className="subtask-reorder" onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation();}}>{([-1,1] as const).map(direction=><button type="button" key={direction} aria-label={tr(direction===-1?'하위 할 일 {0} 위로 이동':'하위 할 일 {0} 아래로 이동',index+1)} title={`${tr(direction===-1?'위로 이동':'아래로 이동')} · ${modifier} ${direction===-1?'↑':'↓'}`} disabled={direction===-1?index===0:index===draft.subtasks.length-1} onMouseDown={e=>e.preventDefault()} onClick={()=>move(item.id,direction)}>{direction===-1?'↑':'↓'}</button>)}</span>}
        <button type="button" className="subtask-remove" aria-label={tr("하위 할 일 {0} 제거", index+1)} disabled={disabled} onClick={()=>save({...current.current,subtasks:current.current.subtasks.filter(x=>x.id!==item.id)})}>×</button>
        </>;}}
      </ChecklistRows>
      {linkError&&<p className="subtask-link-error" role="alert">{linkError}</p>}
      {entryError&&<p className="subtask-entry-error" role="alert">{entryError}</p>}
      {saveError&&<button className="checklist-retry" onClick={()=>save(current.current)}>{tr('저장하지 못했습니다. 다시 저장')}</button>}
    </section>
  </div>;
  function composerRow(){return <li className="subtask-add" key="composer"><span className="subtask-draft-check" aria-hidden="true"/><ChecklistText inputRef={node=>{composer.current=node;}} aria-label={tr("새 하위 할 일")} placeholder={tr("하위 할 일 추가…")} value={newTitle} maxLength={500} disabled={draft.subtasks.length>=100} onChange={e=>updateNewTitle(e.target.value)} onPaste={event=>pasteChecklist(event)} onBlur={event=>{if(event.currentTarget.isConnected&&focusTarget.current!=='composer')add(false);}} onKeyDown={e=>{
    if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
    if(e.key==='Enter'&&!e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopPropagation();if(!e.repeat&&!add()&&!newTitleRef.current.trim()){updateNewTitle('');composer.current?.blur();}}
    else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();updateNewTitle('');composer.current?.blur();}
    else if(e.key==='Backspace'&&!newTitleRef.current){e.preventDefault();e.stopPropagation();const item=current.current.subtasks.at(-1);if(item)focusAfterRender(item.id,true);}
    else if(e.key==='ArrowUp'&&!newTitleRef.current){e.preventDefault();e.stopPropagation();const item=current.current.subtasks.at(-1);if(item)focusAfterRender(item.id,true);}
  }}/></li>;}
}
