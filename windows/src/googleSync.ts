// Keep the unexpanded change feed separate from the date projection. This avoids
// unbounded recurrence expansion and forbidden timeMin/orderBy + syncToken queries.
export type CalendarCall=<T>(method:string,args?:unknown)=>Promise<T>;
type Changes={items?:{id:string;status?:string}[];nextPageToken?:string;nextSyncToken?:string;reset?:boolean};
type Entry={token:string;date:string;items:unknown[];checkedAt:string};
export class GoogleSync {
 private entries=new Map<string,Entry>();
 private queue:Promise<unknown>=Promise.resolve();
 private generation=0;
 clear(){this.generation++;this.entries.clear();}
 read<T>(call:CalendarCall,account:string,calendarId:string,date:string,bounds:{timeMin:string;timeMax:string},force=false):Promise<{items:T[];lastSyncedAt:string}> {
  const generation=this.generation;
  const checked:CalendarCall=async<U>(method:string,args?:unknown)=>{if(generation!==this.generation)throw new Error('Google 연결이 변경되었습니다.');const result=await call<U>(method,args);if(generation!==this.generation)throw new Error('Google 연결이 변경되었습니다.');return result;};
  const operation=this.queue.catch(()=>{}).then(()=>this.load<T>(checked,account,calendarId,date,bounds,force));
  this.queue=operation;return operation;
 }
 private async load<T>(call:CalendarCall,account:string,calendarId:string,date:string,bounds:{timeMin:string;timeMax:string},force:boolean){
  const key=JSON.stringify([account,calendarId]),old=this.entries.get(key);
  let token=old?.token??'',next='',changed=!old,page='',reset=false;
  const seen=new Set<string>();
  for(let count=0;count<100;count++){
   const batch=await call<Changes>('google.changes',{calendarId,syncToken:token,pageToken:page});
   if(batch.reset){
    if(reset||!token)throw new Error('Google 변경 기록을 복구하지 못했습니다. 다시 동기화해 주세요.');
    token='';page='';changed=true;reset=true;seen.clear();continue;
   }
   if(!Array.isArray(batch.items))throw new Error('Google 변경 목록을 읽지 못했습니다.');
   changed=changed||batch.items.length>0;page=batch.nextPageToken??'';
   if(!page){next=batch.nextSyncToken??'';break;}
   if(seen.has(page))throw new Error('Google 변경 목록의 페이지가 반복됩니다.');
   seen.add(page);
  }
  if(!next)throw new Error('Google 변경 기록을 끝까지 불러오지 못했습니다.');
  // Commit token and projection together only after ALL required requests succeed.
  // On errors the last good display survives, and the next refresh retries the delta.
  let items=old?.items??[];
  if(changed||force||old?.date!==date){
   const projection=await call<{items?:T[]}>('google.events',{calendarId,...bounds});
   if(!Array.isArray(projection.items))throw new Error('Google 일정 목록을 읽지 못했습니다.');
   items=projection.items;
  }
  const checkedAt=new Date().toISOString();
  this.entries.set(key,{token:next,date,items,checkedAt});
  if(this.entries.size>100)this.entries.delete(this.entries.keys().next().value!);
  return {items:items as T[],lastSyncedAt:checkedAt};
 }
}
