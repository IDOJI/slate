import React,{useEffect,useRef,useState} from 'react';
import {formatTaskNotes,parseTaskNotes,type TaskNotes} from './subtasks';
import './subtasks.css';
import type {Attachment} from './attachments';

export function TaskNotesEditor({value,disabled,onChange,attachments=[],onAttachment,onDeleteAttachment}:{value:string;disabled:boolean;onChange:(notes:string)=>void;attachments?:Attachment[];onAttachment?:(file:File,data:string)=>void;onDeleteAttachment?:(id:string)=>void}){
  const [draft,setDraft]=useState(()=>parseTaskNotes(value)),[newTitle,setNewTitle]=useState('');
  const current=useRef(draft),panel=useRef<HTMLDivElement>(null);
  const rows=useRef(new Map<string,HTMLInputElement>());
  useEffect(()=>{if(!disabled){const first=current.current.subtasks[0];if(first)rows.current.get(first.id)?.focus();}},[]);
  function navigate(e:React.KeyboardEvent,index:number){
    if(disabled||e.nativeEvent.isComposing||e.altKey||e.shiftKey)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
      e.preventDefault();e.stopPropagation();
      if(!e.repeat){const item=current.current.subtasks[index];if(item)save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,completed:!x.completed}:x)});}
    }else if(!e.ctrlKey&&!e.metaKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
      e.preventDefault();e.stopPropagation();
      const next=Math.max(0,Math.min(current.current.subtasks.length-1,index+(e.key==='ArrowUp'?-1:1)));
      const item=current.current.subtasks[next];if(item)rows.current.get(item.id)?.focus();
    }
  }
  useEffect(()=>{if(!panel.current?.contains(document.activeElement)){const next=parseTaskNotes(value);current.current=next;setDraft(next);}},[value]);
  function save(next:TaskNotes){current.current=next;setDraft(next);onChange(formatTaskNotes(next));}
  function add(){const title=newTitle.trim();if(!title||disabled||current.current.subtasks.length>=100)return;save({...current.current,subtasks:[...current.current.subtasks,{id:crypto.randomUUID(),title,completed:false}]});setNewTitle('');}
  function paste(e:React.ClipboardEvent){const file=Array.from(e.clipboardData.files)[0];if(!file||!onAttachment||disabled)return;if(file.size>10*1024*1024){e.preventDefault();return;}e.preventDefault();const reader=new FileReader();reader.onload=()=>onAttachment(file,String(reader.result));reader.readAsDataURL(file);}
  return <div ref={panel} className="task-notes-editor">
    <label className="notes-label">메모<textarea aria-label="메모" disabled={disabled} value={draft.memo} maxLength={50000} placeholder="아이디어, 참고할 내용, 다음 단계… (Ctrl+V로 파일 붙여넣기)" onPaste={paste} onChange={e=>save({...current.current,memo:e.target.value})}/></label>
    {attachments.length>0&&<div className="task-attachments"><strong>첨부파일</strong>{attachments.map(a=><div className="task-attachment" key={a.id}>{a.mime.startsWith('image/')&&<img src={a.data} alt=""/>}<span>{a.name}</span>{onDeleteAttachment&&<button type="button" aria-label={`${a.name} 삭제`} onClick={()=>onDeleteAttachment(a.id)}>×</button>}</div>)}</div>}
    <section className="subtasks" aria-label="하위 할 일">
      <div className="subtasks-heading"><strong>하위 할 일</strong><span aria-live="polite">{draft.subtasks.filter(x=>x.completed).length} / {draft.subtasks.length}</span></div>
      <ul>{draft.subtasks.map((item,index)=><li key={item.id} className={item.completed?'subtask-completed':''} onKeyDown={e=>navigate(e,index)}>
        <input type="checkbox" aria-label={`${item.title||'하위 할 일'} 완료`} checked={item.completed} disabled={disabled} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,completed:e.target.checked}:x)})}/>
        <input ref={node=>{if(node)rows.current.set(item.id,node);else rows.current.delete(item.id);}} aria-label={`하위 할 일 ${index+1} 제목`} value={item.title} maxLength={500} disabled={disabled} onChange={e=>save({...current.current,subtasks:current.current.subtasks.map(x=>x.id===item.id?{...x,title:e.target.value}:x)})}/>
        <button type="button" className="subtask-remove" aria-label={`하위 할 일 ${index+1} 제거`} disabled={disabled} onClick={()=>save({...current.current,subtasks:current.current.subtasks.filter(x=>x.id!==item.id)})}>×</button>
      </li>)}</ul>
      {!disabled&&<div className="subtask-add"><input aria-label="새 하위 할 일" placeholder="하위 할 일 추가…" value={newTitle} maxLength={500} disabled={draft.subtasks.length>=100} onChange={e=>setNewTitle(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();add();}}}/><button type="button" className="secondary" disabled={!newTitle.trim()||draft.subtasks.length>=100} onClick={add}>추가</button></div>}
      <p className="hint">↑ ↓ 항목 이동 · Ctrl+K 완료 / 해제<br/>Enter로 추가 · 변경 사항 자동 저장<br/>부모 할 일의 완료 상태는 별도로 관리합니다.</p>
    </section>
  </div>;
}
