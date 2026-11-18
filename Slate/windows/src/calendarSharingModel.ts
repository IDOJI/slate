import {isPrivateGoogleIcalUrl} from './icalCalendar';
import {googleHex} from './googleColors';

export interface SharedCalendar {id:string;source:'ical'|'oauth';url?:string;name:string;visible:boolean;color:string|null}
type Field='source'|'url'|'name'|'present'|'visible'|'color';
type Value=string|boolean|null;
export interface CalendarStamp {clock:number;writer:string;value:Value}
export interface CalendarDocument {version:1;entries:Record<string,Partial<Record<Field,CalendarStamp>>>}
const fields:Field[]=['source','url','name','present','visible','color'];
const identifier=(value:unknown,max=1024):value is string=>typeof value==='string'&&value.length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value)&&!['__proto__','constructor','prototype'].includes(value);
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
export function emptyCalendarDocument():CalendarDocument{return {version:1,entries:{}};}
export function validateCalendarDocument(value:unknown):CalendarDocument {
 if(!object(value)||value.version!==1||!object(value.entries)||Object.keys(value.entries).length>300)throw Error('공유 캘린더 설정 형식이 올바르지 않습니다.');
 const result=emptyCalendarDocument();
 for(const [id,row] of Object.entries(value.entries)){
  if(!identifier(id)||!object(row))throw Error('공유 캘린더 설정 형식이 올바르지 않습니다.');
  const entry:Partial<Record<Field,CalendarStamp>>={};
  for(const [field,raw] of Object.entries(row)){
   if(!fields.includes(field as Field)||!object(raw)||!Number.isSafeInteger(raw.clock)||Number(raw.clock)<1||typeof raw.writer!=='string'||!/^[a-f0-9]{32}$/.test(raw.writer))throw Error('공유 캘린더 변경 기록이 올바르지 않습니다.');
   const v=raw.value;
   const valid=field==='present'||field==='visible'?typeof v==='boolean':field==='source'?v==='ical'||v==='oauth':field==='url'?v===null||typeof v==='string'&&isPrivateGoogleIcalUrl(v):field==='color'?v===null||googleHex(v)===v:typeof v==='string'&&v.length<=500&&!v.includes('\0');
   if(!valid)throw Error('공유 캘린더 설정 값이 올바르지 않습니다.');
   entry[field as Field]={clock:Number(raw.clock),writer:raw.writer,value:v as Value};
  }
  result.entries[id]=entry;
 }
 return result;
}
export function canonicalCalendarDocument(doc:CalendarDocument):string {
 return JSON.stringify({version:1,entries:Object.fromEntries(Object.keys(doc.entries).sort().map(id=>[id,Object.fromEntries(fields.filter(field=>doc.entries[id][field]).map(field=>[field,doc.entries[id][field]]))]))});
}
export function mergeCalendarDocuments(...documents:CalendarDocument[]):CalendarDocument {
 const result=emptyCalendarDocument();
 for(const raw of documents)for(const [id,row] of Object.entries(validateCalendarDocument(raw).entries))for(const field of fields){
  const next=row[field];if(!next)continue;
  const entry=result.entries[id]??(result.entries[id]={}),old=entry[field];
  if(!old||next.clock>old.clock||next.clock===old.clock&&(next.writer>old.writer||next.writer===old.writer&&JSON.stringify(next.value)>JSON.stringify(old.value)))entry[field]={...next};
 }
 return validateCalendarDocument(result);
}
export function calendarDocumentItems(doc:CalendarDocument):SharedCalendar[] {
 const rows:SharedCalendar[]=[];
 for(const [id,row] of Object.entries(validateCalendarDocument(doc).entries)){
  if(row.present?.value!==true)continue;
  const source=row.source?.value,url=row.url?.value,name=row.name?.value;
  if((source!=='ical'&&source!=='oauth')||typeof name!=='string'||typeof row.visible?.value!=='boolean'||!row.color)throw Error('공유 캘린더 정보가 일부 없습니다.');
  if(source==='ical'&&(typeof url!=='string'||!isPrivateGoogleIcalUrl(url)||!/^ical-[a-f0-9]{24}$/.test(id)))throw Error('공유 캘린더 연결 주소가 올바르지 않습니다.');
  if(source==='oauth'&&id.startsWith('ical-'))throw Error('공유 캘린더 종류가 올바르지 않습니다.');
  rows.push({id,source,name,visible:row.visible.value,color:row.color.value as string|null,...(source==='ical'?{url:url as string}:{})});
 }
 return rows.sort((a,b)=>a.id.localeCompare(b.id,'en'));
}
/** Compare against the last atomically applied snapshot, never against a stale remote list. */
export function observeCalendarChanges(doc:CalendarDocument,baseline:SharedCalendar[],current:SharedCalendar[],writer:string,bootstrap=false):CalendarDocument {
 if(!/^[a-f0-9]{32}$/.test(writer))throw Error('캘린더 공유 기기 식별자가 올바르지 않습니다.');
 const result=mergeCalendarDocuments(doc),before=new Map(baseline.map(row=>[row.id,row])),now=new Map(current.map(row=>[row.id,row]));
 let clock=Math.max(0,...Object.values(result.entries).flatMap(row=>Object.values(row).map(stamp=>stamp.clock)));
 const stamp=(id:string,field:Field,value:Value)=>{if(clock>=Number.MAX_SAFE_INTEGER-1)throw Error('캘린더 공유 변경 기록이 너무 큽니다.');(result.entries[id]??={})[field]={clock:++clock,writer,value};};
 for(const id of [...new Set([...before.keys(),...now.keys()])].sort()){
  const previous=before.get(id),next=now.get(id);
  if(bootstrap&&result.entries[id])continue;
  if(!next){if(previous)stamp(id,'present',false);continue;}
  if(!previous){stamp(id,'present',true);for(const field of ['source','url','name','visible','color'] as const)stamp(id,field,next[field]??null);}
  else for(const field of ['source','url','name','visible','color'] as const)if((previous[field]??null)!==(next[field]??null))stamp(id,field,next[field]??null);
 }
 const checked=validateCalendarDocument(result);calendarDocumentItems(checked);return checked;
}
