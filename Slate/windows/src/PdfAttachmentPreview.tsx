import {useEffect,useRef,useState} from 'react';
import {getDocument,PDFWorker,TextLayer,type PDFDocumentProxy,type PDFDocumentLoadingTask,type RenderTask} from 'pdfjs-dist';
import BundledPdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?worker&inline';
import {t as tr} from './i18n';
import type {Attachment} from './attachments';
import {attachmentBytes,pdfPageGeometry} from './pdfAttachmentModel';
import {LocalPdfAssets} from './pdfAssets';

export function PdfAttachmentPreview({item}:{item:Attachment}){
 const stage=useRef<HTMLDivElement>(null),paper=useRef<HTMLDivElement>(null),passwordInput=useRef<HTMLInputElement>(null),unlock=useRef<((password:string)=>void)|null>(null);
 const [pdf,setPdf]=useState<PDFDocumentProxy|null>(null),[page,setPage]=useState(1),[pageText,setPageText]=useState('1'),[zoom,setZoom]=useState('fit'),[bounds,setBounds]=useState({width:1,height:1}),[loading,setLoading]=useState(true),[rendering,setRendering]=useState(false),[failed,setFailed]=useState(false),[passwordPrompt,setPasswordPrompt]=useState(false),[wrongPassword,setWrongPassword]=useState(false),[password,setPassword]=useState('');
 useEffect(()=>{
  let active=true,port:Worker|undefined,worker:PDFWorker|undefined,task:PDFDocumentLoadingTask|undefined;
  try{
   port=new BundledPdfWorker();worker=PDFWorker.create({port});
   task=getDocument({data:attachmentBytes(item.data),worker,BinaryDataFactory:LocalPdfAssets,useWorkerFetch:false,useSystemFonts:true,cMapPacked:true,enableXfa:false,maxImageSize:16_000_000,verbosity:0});
   task.onPassword=(update:(value:string)=>void,reason:number)=>{if(!active)return;unlock.current=update;setPasswordPrompt(true);setWrongPassword(reason===2);setLoading(false);};
   void task.promise.then(document=>{if(!active)return;setPdf(document);setLoading(false);setPasswordPrompt(false);unlock.current=null;stage.current?.focus({preventScroll:true});}).catch(()=>{if(active){setFailed(true);setLoading(false);setPasswordPrompt(false);stage.current?.focus({preventScroll:true});}});
  }catch{setFailed(true);setLoading(false);}
  return()=>{active=false;unlock.current=null;const dispose=()=>{worker?.destroy();port?.terminate();};if(task)void task.destroy().catch(()=>{}).finally(dispose);else dispose();};
 },[item.data]);
 useEffect(()=>{if(passwordPrompt)passwordInput.current?.focus({preventScroll:true});},[passwordPrompt,wrongPassword]);
 useEffect(()=>{const element=stage.current;if(!element)return;const observer=new ResizeObserver(()=>{const box=element.getBoundingClientRect();setBounds(current=>current.width===box.width&&current.height===box.height?current:{width:box.width,height:box.height});});observer.observe(element);return()=>observer.disconnect();},[]);
 useEffect(()=>{
  if(!pdf||!paper.current||bounds.width<=48||bounds.height<=48)return;
  let active=true,render:RenderTask|undefined,text:TextLayer|undefined;setRendering(true);paper.current.replaceChildren();
  void (async()=>{
   const documentPage=await pdf.getPage(page);if(!active)return;
   // The outer box is stable while scrollbars appear/disappear; reserve their space without resize loops.
   const base=documentPage.getViewport({scale:1}),geometry=pdfPageGeometry(base.width,base.height,bounds.width-48,bounds.height-48,zoom,devicePixelRatio),viewport=documentPage.getViewport({scale:geometry.scale});
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(viewport.width*geometry.outputScale));canvas.height=Math.max(1,Math.ceil(viewport.height*geometry.outputScale));canvas.style.width=`${viewport.width}px`;canvas.style.height=`${viewport.height}px`;canvas.setAttribute('aria-hidden','true');
   const layer=document.createElement('div');layer.className='textLayer';layer.style.setProperty('--total-scale-factor',String(geometry.scale));
   render=documentPage.render({canvas,viewport,transform:[geometry.outputScale,0,0,geometry.outputScale,0,0]});await render.promise;if(!active)return;
   // TextLayer consumes getReader() directly; WebKit lacks ReadableStream async iteration.
   text=new TextLayer({textContentSource:documentPage.streamTextContent(),container:layer,viewport});await text.render();if(!active)return;
   const surface=paper.current!;surface.style.width=`${viewport.width}px`;surface.style.height=`${viewport.height}px`;surface.replaceChildren(canvas,layer);surface.dataset.page=String(page);setRendering(false);documentPage.cleanup();
  })().catch(error=>{if(active&&error?.name!=='RenderingCancelledException'){setFailed(true);setRendering(false);}});
  return()=>{active=false;render?.cancel();text?.cancel();};
 },[pdf,page,zoom,bounds]);
 function changePage(value:number){if(!pdf)return;const next=Math.max(1,Math.min(pdf.numPages,Math.trunc(value)));setPage(next);setPageText(String(next));stage.current?.scrollTo(0,0);}
 function commitPage(){const value=Number(pageText);if(Number.isFinite(value)&&pageText.trim())changePage(value);else setPageText(String(page));}
 return <div className="pdf-preview">
  <div className="pdf-preview-toolbar" role="group" aria-label={tr('PDF 보기 도구')}>
   <button type="button" aria-label={tr('이전 페이지')} disabled={!pdf||page<=1||failed} onClick={()=>changePage(page-1)}>‹</button><input aria-label={tr('PDF 페이지')} inputMode="numeric" value={pageText} disabled={!pdf||failed} onChange={event=>setPageText(event.target.value)} onBlur={commitPage} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();commitPage();}}}/><span aria-live="polite">/ {pdf?.numPages??'—'}</span><button type="button" aria-label={tr('다음 페이지')} disabled={!pdf||page>=pdf.numPages||failed} onClick={()=>changePage(page+1)}>›</button>
   <select aria-label={tr('PDF 확대 배율')} value={zoom} disabled={!pdf||failed} onChange={event=>setZoom(event.target.value)}><option value="fit">{tr('페이지에 맞춤')}</option><option value="width">{tr('너비에 맞춤')}</option>{['0.5','1','1.5','2','3'].map(value=><option key={value} value={value}>{Number(value)*100}%</option>)}</select>
  </div>
  {passwordPrompt&&<form className="pdf-password" onSubmit={event=>{event.preventDefault();if(!password)return;stage.current?.focus({preventScroll:true});setLoading(true);setPasswordPrompt(false);unlock.current?.(password);setPassword('');}}><label>{tr('PDF 비밀번호')}<input ref={passwordInput} type="password" autoComplete="off" value={password} onChange={event=>setPassword(event.target.value)}/></label><button type="submit" disabled={!password}>{tr('PDF 열기')}</button>{wrongPassword&&<p role="alert">{tr('비밀번호가 올바르지 않습니다.')}</p>}</form>}
  <div ref={stage} className={`pdf-preview-stage ${zoom==='fit'?'fit':''}`} role="region" aria-label={tr('PDF 문서')} tabIndex={0} aria-busy={loading||rendering}>
   {failed?<p role="alert">{tr('PDF를 표시할 수 없습니다. 파일을 확인해 주세요.')}</p>:<>{(loading||rendering)&&<p className="pdf-preview-loading" role="status">{tr('PDF 불러오는 중…')}</p>}<div ref={paper} className="pdf-preview-paper" role="document" aria-label={tr('PDF {0}페이지',page)} hidden={loading||rendering||passwordPrompt}/></>}
  </div>
 </div>;
}
