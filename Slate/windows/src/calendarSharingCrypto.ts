import {canonicalCalendarDocument,validateCalendarDocument,type CalendarDocument} from './calendarSharingModel';
const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode=(value:string,max:number)=>{if(typeof value!=='string'||value.length>max||!/^[-_A-Za-z0-9]+$/.test(value))throw Error('캘린더 공유 암호문이 올바르지 않습니다.');const raw=atob(value.replaceAll('-','+').replaceAll('_','/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));};
export function newCalendarCode():string{return 'SLATE1-'+encode(crypto.getRandomValues(new Uint8Array(32)));}
export function calendarCodeKey(code:string):Uint8Array<ArrayBuffer> {
 const value=code.trim();if(!/^SLATE1-[-_A-Za-z0-9]{43}$/.test(value))throw Error('캘린더 연결코드를 확인해 주세요.');
 const bytes=decode(value.slice(7),43);if(bytes.length!==32||encode(bytes)!==value.slice(7))throw Error('캘린더 연결코드를 확인해 주세요.');return bytes;
}
export async function calendarShareId(code:string):Promise<string>{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',calendarCodeKey(code)))].slice(0,16).map(v=>v.toString(16).padStart(2,'0')).join('');}
export interface CalendarCipher {version:1;iv:string;data:string}
export interface CalendarCipherContext {origin:string;owner:string;share:string;device:string}
const aad=(context:CalendarCipherContext)=>new TextEncoder().encode(JSON.stringify(['Slate.CalendarSharing.v1',context.origin,context.owner,context.share,context.device]));
async function key(code:string){return crypto.subtle.importKey('raw',calendarCodeKey(code),'AES-GCM',false,['encrypt','decrypt']);}
export async function encryptCalendarDocument(doc:CalendarDocument,code:string,context:CalendarCipherContext):Promise<CalendarCipher> {
 const bytes=new TextEncoder().encode(canonicalCalendarDocument(validateCalendarDocument(doc)));if(bytes.length>512000)throw Error('공유할 캘린더 설정이 너무 큽니다.');
 const iv=crypto.getRandomValues(new Uint8Array(12)),data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(context),tagLength:128},await key(code),bytes));
 // Avoid spreading a large document onto the JavaScript call stack.
 let text='';for(let i=0;i<data.length;i+=8192)text+=String.fromCharCode(...data.subarray(i,i+8192));
 return {version:1,iv:encode(iv),data:btoa(text).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')};
}
export async function decryptCalendarDocument(value:unknown,code:string,context:CalendarCipherContext):Promise<CalendarDocument> {
 try{
  const blob=value as CalendarCipher;if(!blob||blob.version!==1)throw Error();const iv=decode(blob.iv,16),data=decode(blob.data,700000);if(iv.length!==12||data.length<16)throw Error();
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(context),tagLength:128},await key(code),data);
  return validateCalendarDocument(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
 }catch{throw Error('캘린더 연결코드가 다르거나 공유 설정을 확인할 수 없습니다. 기존 연결은 유지됩니다.');}
}
