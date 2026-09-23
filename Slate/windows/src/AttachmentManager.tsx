import React from 'react';
import {formatBytes,sortAttachments,type Attachment} from './attachments';
import './attachments.css';
export function AttachmentManager({items,onDelete}:{items:Attachment[];onDelete:(id:string)=>void}){
 const total=items.reduce((n,x)=>n+x.size,0);
 return <section className="attachment-manager"><div className="attachment-summary"><strong>첨부파일 {items.length}개</strong><span>현재 사용량 {formatBytes(total)}</span><small>로컬 첨부 저장소 기준 · 서버 용량은 Supabase Storage 연결 후 표시됩니다</small></div><div className="attachment-list">{sortAttachments(items).map(a=><article className="attachment-card" key={a.id}>{a.mime.startsWith('image/')?<img src={a.data} alt={a.name}/>:<div className="attachment-file">DOC</div>}<div className="attachment-info"><strong title={a.name}>{a.name}</strong><span>{formatBytes(a.size)} · {new Date(a.createdAt).toLocaleDateString('ko-KR')}</span></div><button className="text-button subtle-danger" onClick={()=>onDelete(a.id)}>삭제</button></article>)}{!items.length&&<p className="empty-state">첨부파일이 없습니다.</p>}</div></section>;
}
