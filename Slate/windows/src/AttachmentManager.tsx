import {t as tr,localeTag} from './i18n';
import React,{useState} from 'react';
import {formatBytes,sortAttachments,canPreviewAttachment,isPdfAttachment,type Attachment} from './attachments';
import {AttachmentPreview} from './AttachmentPreview';
import './attachments.css';
export function AttachmentManager({items,onDelete}:{items:Attachment[];onDelete:(id:string)=>void}){
 const total=items.reduce((n,x)=>n+x.size,0);
 const [previewId,setPreviewId]=useState<string|null>(null),preview=items.find(item=>item.id===previewId);
 const info=(a:Attachment)=><span className="attachment-info"><strong title={a.name}>{a.name}</strong><span>{formatBytes(a.size)} · {new Date(a.createdAt).toLocaleDateString(localeTag())}</span></span>;
 return <section className="attachment-manager"><div className="attachment-summary"><strong>{tr("첨부파일 ")}{items.length}{tr("개")}</strong><span>{tr("현재 사용량 ")}{formatBytes(total)}</span><small>{tr("로컬 첨부 저장소 기준 · 서버 용량은 Supabase Storage 연결 후 표시됩니다")}</small></div><div className="attachment-list">{sortAttachments(items).map(a=><article className="attachment-card" key={a.id}>{canPreviewAttachment(a)?<button type="button" className="attachment-open" aria-label={tr('{0} 미리보기',a.name)} title={tr('{0} 미리보기',a.name)} onClick={()=>setPreviewId(a.id)}>{isPdfAttachment(a)?<span className="attachment-file attachment-pdf-icon">PDF</span>:<img src={a.data} alt=""/>}{info(a)}</button>:<><div className="attachment-file">DOC</div>{info(a)}</>}<button className="text-button subtle-danger" onClick={()=>onDelete(a.id)}>{tr("삭제")}</button></article>)}{!items.length&&<p className="empty-state">{tr("첨부파일이 없습니다.")}</p>}</div>{preview&&<AttachmentPreview key={preview.id} item={preview} onClose={()=>setPreviewId(null)}/>}</section>;
}
