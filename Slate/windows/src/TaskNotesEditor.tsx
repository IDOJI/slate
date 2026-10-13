import {t as tr} from './i18n';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {formatTaskNotes,parseTaskNotes,type TaskNotes} from './subtasks';
import './subtasks.css';
import type {Attachment} from './attachments';
import {insertChecklistItem,moveChecklistItem} from './checklistEditing';

export function TaskNotesEditor({value,disabled,onChange,attachments=[],onAttachment,onDeleteAttachment}:{value:string;disabled:boolean;onChange:(notes:string)=>Promise<void>|void;attachments?:Attachment[];onAttachment?:(file:File,data:string)=>void;onDeleteAttachment?:(id:string)=>void}){
  const [draft,setDraft]=useState(()=>parseTaskNotes(value)),[newTitle,setNewTitle]=useState(''),[collapsed,setCollapsed]=useState(false),[insertAt,setInsertAt]=useState<number|null>(null),[saveError,setSaveError]=useState(false);
  const current=useRef(draft),panel=useRef<HTMLDivElement>(null),composer=useRef<HTMLInputElement>(null),toggle=useRef<HTMLButtonElement>(null),rows=useRef(new Map<string,HTMLInputElement>()),pending=useRef(0),version=useRef(0),dirty=useRef(false);
  const mac=!!window.webkit?.messageHandlers?.slate;
  const [focusTick,setFocusTick]=useState(0),focusTarget=useRef<string|null>(null);
  const focusAfterRender=(id:string)=>{focusTarget.current=id;setFocusTick(value=>value+1);};
  useLayoutEffect(()=>{const id=focusTarget.current;if(id){if(id==='composer')composer.current?.focus();else rows.current.get(id)?.focus();focusTarget.current=null;}},[focusTick,draft,collapsed,insertAt]);
  const focusComposer=(index:number|null=null)=>{setCollapsed(false);setInsertAt(index);focusAfterRender('composer');};
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if(disabled||event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey||document.querySelector('.overlay,[role=dialog],[role=menu]'))return;if((event.metaKey||event.ctrlKey)&&event.shiftKey&&event.key.toLowerCase()==='l'){event.preventDefault();event.stopPropagation();if(!event.repeat)focusComposer();}};window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);},[disabled]);
  function navigate(e:React.KeyboardEvent,index:number){
    if(disabled||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||e.altKey)return;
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
    {attachments.length>0&&<div className="task-attachments"><strong>{tr("첨부파일")}</strong>{attachments.map(a=><div className="task-attachment" key={a.id}>{a.mime.startsWith('image/')&&<img src={a.data} alt=""/>}<span>{a.name}</span>{onDeleteAttachment&&<button type="button" aria-label={tr("{0} 삭제", a.name)} onClick={()=>onDeleteAttachment(a.id)}>×</button>}</div>)}</div>}
    <section className="subtasks" aria-label={tr("하위 할 일")} onKeyDown={e=>{
      if(disabled||e.defaultPrevented||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||e.altKey||e.shiftKey||!(e.ctrlKey||e.metaKey)||(e.key.toLowerCase()!=='n'&&e.code!=='KeyN'))return;
      e.preventDefault();e.stopPropagation();if(e.repeat)return;
      const row=(e.target as HTMLElement).closest<HTMLElement>('[data-subtask-id]'),index=row?current.current.subtasks.findIndex(item=>item.id===row.dataset.subtaskId):-1;
      if(index>=0)focusComposer(index+1);
      else if((e.target as HTMLElement).closest('.subtask-add')){if(newTitle.trim())add();else focusComposer(insertAt);}
      else focusComposer();
    }}>
      <div className="subtasks-heading"><button ref={toggle} type="button" className="subtasks-disclosure" aria-label={tr(collapsed?'하위 할 일 펼치기':'하위 할 일 접기')} aria-expanded={!collapsed} onClick={()=>setCollapsed(value=>!value)}><span aria-hidden="true" className={collapsed?'':'expanded'}>›</span><strong>{tr("하위 할 일")}</strong><span aria-live="polite">{draft.subtasks.filter(x=>x.completed).length} / {draft.subtasks.length}</span></button>{!disabled&&<button className="subtasks-new" aria-label={tr('하위 할 일 입력 시작')} title={mac?'⌘⇧L':'Ctrl+Shift+L'} onClick={()=>focusComposer()}><span aria-hidden="true">＋</span><kbd>{mac?'⌘⇧L':'Ctrl⇧L'}</kbd></button>}</div>
      {!collapsed&&<><ul>{draft.subtasks.map((item,index)=><React.Fragment key={item.id}>{!disabled&&insertAt===index&&composerRow()}<li className={item.completed?'subtask-completed':''} data-subtask-id={item.id} onKeyDown={e=>navigate(e,index)}>
        <input type="checkbox" aria-label={tr("{0} 완료", item.title||tr("하위 할 일"))} checked={item.completed} disabled={disabled} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,completed:e.target.checked}:x)})}/>
        <input ref={node=>{if(node)rows.current.set(item.id,node);else rows.current.delete(item.id);}} aria-label={tr("하위 할 일 {0} 제목", index+1)} value={item.title} maxLength={500} disabled={disabled} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,title:e.target.value}:x)})}/>
        <button type="button" className="subtask-remove" aria-label={tr("하위 할 일 {0} 제거", index+1)} disabled={disabled} onClick={()=>save({...current.current,subtasks:current.current.subtasks.filter(x=>x.id!==item.id)})}>×</button>
      </li></React.Fragment>)}{!disabled&&(insertAt==null||insertAt>=draft.subtasks.length)&&composerRow()}</ul>
      <details className="checklist-help"><summary>{tr('체크리스트 단축키')}</summary><p>{mac?'⌘N':'Ctrl+N'} · {tr('현재 항목 아래에 하위 할 일 입력')}<br/>{mac?'⌘⇧L':'Ctrl+Shift+L'} · {tr('하위 할 일 입력 시작')}<br/>Enter · {tr('추가하고 계속 입력')}<br/>{mac?'⌘K':'Ctrl+K'} · {tr('완료 / 완료 해제')}<br/>↑ ↓ · {tr('항목 이동')} · {mac?'⌘⇧↑ ↓':'Ctrl+Shift+↑ ↓'} · {tr('순서 변경')}<br/>{tr('부모 할 일의 완료 상태는 별도로 관리합니다.')}</p></details></>}
      {saveError&&<button className="checklist-retry" onClick={()=>save(current.current)}>{tr('저장하지 못했습니다. 다시 저장')}</button>}
    </section>
  </div>;
  function composerRow(){return <li className="subtask-add" key="composer"><span aria-hidden="true">＋</span><input ref={composer} aria-label={tr("새 하위 할 일")} placeholder={tr("하위 할 일 추가…")} value={newTitle} maxLength={500} disabled={draft.subtasks.length>=100} onChange={e=>setNewTitle(e.target.value)} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;if(e.key==='Enter'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopPropagation();if(!e.repeat)add();}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setNewTitle('');setInsertAt(null);toggle.current?.focus();}else if(e.key==='ArrowUp'&&!newTitle){e.preventDefault();e.stopPropagation();const item=current.current.subtasks[(insertAt??current.current.subtasks.length)-1];if(item)rows.current.get(item.id)?.focus();}}}/>{!!newTitle.trim()&&<button type="button" className="subtask-submit" aria-label={tr('하위 할 일 추가')} disabled={draft.subtasks.length>=100} onClick={add} title={tr('Enter로 추가')}>↵</button>}</li>;}
}
