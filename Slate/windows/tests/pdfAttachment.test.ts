import assert from 'node:assert/strict';
import test from 'node:test';
import {attachmentBytes,pdfPageGeometry} from '../src/pdfAttachmentModel';
import {canPreviewAttachment,isPdfAttachment,type Attachment} from '../src/attachments';
const item=(mime:string,name='file.bin'):Attachment=>({id:'one',taskId:'task',mime,name,size:1,createdAt:'2026-10-16',data:'data:application/pdf;base64,JVBERi0xLjc='});
test('PDF MIME and extension fallback expose existing and newly pasted files without enabling other documents',()=>{
 for(const [mime,name] of [['application/pdf','file.bin'],['APPLICATION/PDF; charset=binary','file.bin'],['application/x-pdf','file.bin'],['application/octet-stream','REPORT.PDF'],['','report.pdf']]){assert(isPdfAttachment(item(mime,name)));assert(canPreviewAttachment(item(mime,name)));}
 assert(canPreviewAttachment(item('image/png','image.png')));assert(!isPdfAttachment(item('image/png','image.png')));assert(!canPreviewAttachment(item('text/plain','file.txt')));assert(!canPreviewAttachment(item('application/octet-stream','report.pdf.exe')));
});
test('only local encoded bytes are decoded and the stored attachment remains untouched',()=>{
 const data='data:application/octet-stream;base64,JVBERi0xLjc=';assert.equal(new TextDecoder().decode(attachmentBytes(data)),'%PDF-1.7');assert.equal(data,'data:application/octet-stream;base64,JVBERi0xLjc=');for(const bad of ['https://example.com/file.pdf','file:///C:/file.pdf','data:application/pdf,hello','data:application/pdf;base64,%%!'])assert.throws(()=>attachmentBytes(bad));assert.throws(()=>attachmentBytes('data:application/pdf;base64,'+'A'.repeat(14*1024*1024+1)),RangeError);
});
test('fitted portrait and landscape pages stay inside the viewport and width-fit preserves proportions',()=>{
 for(const [w,h] of [[612,792],[792,612]]){const fit=pdfPageGeometry(w,h,800,500,'fit',1.48);assert(fit.width<=800&&fit.height<=500);assert(Math.abs(fit.width/fit.height-w/h)<1e-10);}
 const width=pdfPageGeometry(612,792,800,500,'width');assert.equal(width.width,800);assert(width.height>500);
});
test('percentage zoom uses PDF-to-CSS units and high-DPI canvases have bounded memory and dimensions',()=>{
 const full=pdfPageGeometry(612,792,800,500,'1');assert.equal(full.width,816);assert.equal(full.height,1056);const half=pdfPageGeometry(612,792,800,500,'0.5');assert.equal(full.width/half.width,2);
 for(const [w,h] of [[612,792],[1000000,1000000],[1000000,1],[1,1000000]]){const result=pdfPageGeometry(w,h,800,500,'3',4);assert(result.width<=16384&&result.height<=16384);assert(result.width*result.outputScale<=8192);assert(result.height*result.outputScale<=8192);assert(result.width*result.height*result.outputScale**2<=16_000_001);}
 assert.throws(()=>pdfPageGeometry(0,1,1,1,'fit'),RangeError);assert.throws(()=>pdfPageGeometry(NaN,1,1,1,'fit'),RangeError);
});
