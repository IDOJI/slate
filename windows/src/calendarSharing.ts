import type {Bridge} from './sync';
import {calendarCodeKey,calendarShareId,newCalendarCode,encryptCalendarDocument,decryptCalendarDocument,type CalendarCipher} from './calendarSharingCrypto';
import {calendarDocumentItems,canonicalCalendarDocument,emptyCalendarDocument,mergeCalendarDocuments,observeCalendarChanges,validateCalendarDocument,type CalendarDocument,type SharedCalendar} from './calendarSharingModel';

export interface CalendarSharingStatus {supported:boolean;enabled:boolean;paired?:boolean;lastSyncedAt?:string;lastError?:string}
export interface CalendarSharingBinding {url:string;userId:string}
interface NativeSharingState {device:string;code:string;document:CalendarDocument;baseline:SharedCalendar[];current:SharedCalendar[];fingerprint:string;bootstrap:boolean}
interface RemoteDevice {owner_id:string;share_id:string;device_id:string;encrypted:CalendarCipher}
type Request=(path:string,init?:RequestInit)=>Promise<unknown>;
const validDevice=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
export class CalendarSharingClient {
 constructor(private call:Bridge,private request:Request,private binding:CalendarSharingBinding,private onApplied:()=>void=()=>{}){}
 private async readRemote(code:string):Promise<{share:string;rows:RemoteDevice[];documents:CalendarDocument[]}> {
  const share=await calendarShareId(code),params=new URLSearchParams({select:'owner_id,share_id,device_id,encrypted',owner_id:'eq.'+this.binding.userId,share_id:'eq.'+share,order:'device_id.asc',limit:'33'});
  let raw:unknown;
  try{raw=await this.request('/rest/v1/slate_calendar_devices?'+params);}
  catch(error){if(error instanceof Error&&/404|PGRST205|42P01/.test(error.message))throw Error('캘린더 공유를 사용하려면 동기화 서버 업데이트가 필요합니다. 기존 할 일 동기화는 계속 사용할 수 있습니다.');throw Error('공유 캘린더 설정을 가져오지 못했습니다. 기존 연결은 유지됩니다.');}
  if(!Array.isArray(raw)||raw.length>32)throw Error('공유 캘린더 기기 목록을 확인해 주세요.');
  const rows=raw as RemoteDevice[],seen=new Set<string>(),documents:CalendarDocument[]=[];
  for(const row of rows){
   if(!row||row.owner_id!==this.binding.userId||row.share_id!==share||!validDevice(row.device_id)||seen.has(row.device_id))throw Error('공유 캘린더 계정 또는 기기 정보가 일치하지 않습니다.');
   seen.add(row.device_id);documents.push(await decryptCalendarDocument(row.encrypted,code,{origin:this.binding.url,owner:this.binding.userId,share,device:row.device_id}));
  }
  return {share,rows,documents};
 }
 async pair(input?:string):Promise<void> {
  const code=input?.trim()||newCalendarCode();calendarCodeKey(code);
  const remote=await this.readRemote(code);if(input&&!remote.rows.length)throw Error('이 계정의 캘린더 연결코드를 찾지 못했습니다. 원래 기기에서 공유를 켠 뒤 코드를 확인해 주세요.');
  // Verify every encrypted document before changing the local pairing state.
  calendarDocumentItems(mergeCalendarDocuments(emptyCalendarDocument(),...remote.documents));
  await this.call('google.sharing.enable',{binding:this.binding,code});await this.sync();
 }
 async sync():Promise<boolean> {
  const state=await this.call<NativeSharingState|null>('google.sharing.read',{binding:this.binding});if(!state)return false;
  if(!validDevice(state.device))throw Error('캘린더 공유 기기 정보를 확인해 주세요.');
  const local=validateCalendarDocument(state.document),remote=await this.readRemote(state.code);
  // On first join remote values win for known IDs; previously local-only feeds are retained.
  const observed=state.bootstrap?observeCalendarChanges(mergeCalendarDocuments(local,...remote.documents),[],state.current,state.device,true):observeCalendarChanges(local,state.baseline,state.current,state.device);
  const merged=mergeCalendarDocuments(observed,...remote.documents),items=calendarDocumentItems(merged);
  const applied=await this.call<{changed:boolean}>('google.sharing.apply',{binding:this.binding,fingerprint:state.fingerprint,document:merged,items});
  if(applied.changed)this.onApplied();
  const own=remote.rows.findIndex(row=>row.device_id===state.device),same=own>=0&&canonicalCalendarDocument(remote.documents[own])===canonicalCalendarDocument(merged);
  if(!same){
   if(own<0&&remote.rows.length>=32)throw Error('공유 가능한 기기 수를 초과했습니다. 기존 연결은 유지됩니다.');
   const encrypted=await encryptCalendarDocument(merged,state.code,{origin:this.binding.url,owner:this.binding.userId,share:remote.share,device:state.device});
   let receipt:unknown;
   try{receipt=await this.request('/rest/v1/slate_calendar_devices?on_conflict=owner_id,share_id,device_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({owner_id:this.binding.userId,share_id:remote.share,device_id:state.device,encrypted})});}
   catch{throw Error('캘린더 설정 전송을 완료하지 못했습니다. 이 기기의 설정은 보관하며 다음 동기화에서 재시도합니다.');}
   if(!Array.isArray(receipt)||receipt.length!==1||receipt[0]?.owner_id!==this.binding.userId||receipt[0]?.share_id!==remote.share||receipt[0]?.device_id!==state.device||receipt[0]?.encrypted?.version!==1||receipt[0]?.encrypted?.iv!==encrypted.iv||receipt[0]?.encrypted?.data!==encrypted.data)throw Error('캘린더 설정의 서버 저장 확인을 받지 못했습니다. 다음 동기화에서 재시도합니다.');
  }
  await this.call('google.sharing.synced',{binding:this.binding});
  return applied.changed;
 }
}
