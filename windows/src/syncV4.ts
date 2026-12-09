import type {Category,Section,Task,EntityName,Change} from './types';
import {fromServerRow,toServerRow,type Bridge} from './sync';
import {keepBoth} from './syncKeepBoth';

type Item=Category|Section|Task;
type Row=Record<string,unknown>;
type Pending={id:number;entity:EntityName;entityId:string;payload:Item;baseKnown?:boolean;base?:Item|null;legacyDdayMissing?:boolean;legacyScheduleTimeMissing?:boolean};
export type SyncConflict={entity:EntityName;entityId:string;ids:number[];local:Item;remote:Item;candidate:Item;fields:string[]};
type Receipt={applied?:boolean;duplicate?:boolean;conflict?:boolean;fields?:string[];row?:Row;candidate?:Row};
const entities:EntityName[]=['categories','sections','tasks'];
const key=(item:{entity:EntityName;entityId:string})=>`${item.entity}:${item.entityId}`;
function verifiedRow(entity:EntityName,row:Row|undefined,owner:string,identity?:string):Change {
  if(!row||row.owner_id!==owner||(identity!==undefined&&row.id!==identity))throw Error('서버 항목의 계정·식별자가 일치하지 않아 변경사항을 보관했습니다.');
  if(typeof row.created_at!=='string'||typeof row.sort_key!=='string'||typeof row[entity==='tasks'?'title':'name']!=='string')throw Error('서버 항목의 필수 정보가 없어 변경사항을 보관했습니다.');
  if(entity==='tasks'&&(typeof row.dday_enabled!=='boolean'||!Object.hasOwn(row,'scheduled_start_minute')||!Object.hasOwn(row,'scheduled_end_minute')))throw Error('서버의 D-Day·시간표 정보가 없어 변경사항을 보관했습니다.');
  return fromServerRow(entity,row);
}

export class SyncV4 {
  constructor(private call:Bridge,private request:(path:string,body:unknown)=>Promise<unknown>){}
  async conflicts():Promise<SyncConflict[]> {
    const raw=await this.call<string|null>('sync.cache.get',{key:'conflicts'});
    if(!raw)return [];
    const result:unknown=JSON.parse(raw);if(!Array.isArray(result))throw Error('저장된 동기화 충돌 목록을 읽을 수 없습니다.');
    return result as SyncConflict[];
  }
  private save(items:SyncConflict[]){return this.call('sync.cache.set',{key:'conflicts',value:JSON.stringify(items)});}
  async resolve(conflict:SyncConflict,choice:'local'|'remote'){
    // The host compares the exact pending IDs inside the same transaction that
    // writes the choice. A click cannot discard edits made after the preview.
    await this.call('sync.resolve',{...conflict,choice});
    await this.save((await this.conflicts()).filter(item=>key(item)!==key(conflict)));
  }
  async run(installation:string,owner:string,preserveBoth=false):Promise<void> {
    const pending=await this.call<Pending[]>('sync.pending');
    const groups=new Map<string,{first:Pending;latest:Pending;ids:number[]}>();
    for(const item of [...pending].sort((a,b)=>a.id-b.id)){
      if(!entities.includes(item.entity)||item.entityId!==item.payload.id||!Number.isSafeInteger(item.id)||item.id<1)throw Error('동기화 대기열이 올바르지 않습니다.');
      const group=groups.get(key(item))??{first:item,latest:item,ids:[]};group.latest=item;group.ids.push(item.id);groups.set(key(item),group);
    }
    const conflicts=new Map((await this.conflicts()).filter(item=>groups.has(key(item))).map(item=>[key(item),item]));
    const blocked=new Set<string>();
    for(const entity of entities)for(const group of groups.values()){
      const {first,latest,ids}=group;if(latest.entity!==entity)continue;
      const value=latest.payload as Task;
      if((value.categoryId&&blocked.has(`categories:${value.categoryId}`))||(value.sectionId&&blocked.has(`sections:${value.sectionId}`))){blocked.add(key(latest));continue;}
      const receipt=await this.request(preserveBoth?'/rest/v1/rpc/slate_apply_change_keep_both':'/rest/v1/rpc/slate_apply_change_v4',{
        p_entity:entity,p_mutation_id:`${installation}:${latest.id}`,
        p_value:toServerRow(entity,latest.payload,latest.legacyDdayMissing,latest.legacyScheduleTimeMissing),
        p_base_known:first.baseKnown===true,
        p_base:first.baseKnown&&first.base?toServerRow(entity,first.base):null,
      }) as Receipt;
      if(!receipt||(!receipt.applied&&!receipt.duplicate&&!receipt.conflict))throw Error('서버 저장 확인을 받지 못해 변경사항을 보관했습니다.');
      const remote=verifiedRow(entity,receipt.row,owner,latest.entityId).value;
      if(receipt.conflict){
        if(preserveBoth){
          await keepBoth(this.call,[{entity,ids,local:latest.payload,remote}],[],true);
          conflicts.delete(key(latest));await this.save([...conflicts.values()]);continue;
        }
        if(!receipt.candidate||receipt.candidate.owner_id!==owner||!Array.isArray(receipt.fields))throw Error('충돌 응답이 올바르지 않습니다.');
        conflicts.set(key(latest),{entity,entityId:latest.entityId,ids,local:latest.payload,remote,candidate:verifiedRow(entity,receipt.candidate,owner,latest.entityId).value,fields:receipt.fields});
        blocked.add(key(latest));
        await this.save([...conflicts.values()]);
        continue;
      }
      // Store acknowledgment only after the RPC's atomic commit. Lost responses
      // retry with the same ID and cannot replay an old edit over another device.
      await this.call('sync.ack',{ids});conflicts.delete(key(latest));
      await this.save([...conflicts.values()]);
    }
    let cursor=await this.call<string|null>('sync.cache.get',{key:'cursor'})??'0';
    if(!/^\d{1,19}$/.test(cursor))throw Error('저장된 동기화 위치가 올바르지 않습니다.');
    for(let page=0;page<10000;page++){
      const result=await this.request('/rest/v1/rpc/slate_pull_changes',{p_cursor:cursor,p_limit:300}) as {cursor:string;has_more:boolean;changes:{entity:EntityName;row:Row}[]};
      if(!result||typeof result.cursor!=='string'||!/^\d{1,19}$/.test(result.cursor)||BigInt(result.cursor)<BigInt(cursor)||!Array.isArray(result.changes)||typeof result.has_more!=='boolean')throw Error('서버 변경분 응답이 올바르지 않습니다.');
      if(result.has_more&&BigInt(result.cursor)<=BigInt(cursor))throw Error('동기화 위치가 진행되지 않습니다.');
      const changes:Change[]=result.changes.map(item=>{
        if(!entities.includes(item.entity)||item.row?.owner_id!==owner)throw Error('다른 계정의 변경분이 반환되어 중지했습니다.');
        return verifiedRow(item.entity,item.row,owner);
      });
      if(changes.length)await this.call('sync.merge',{changes});
      // Persist after merge; interruption repeats this page instead of losing it.
      cursor=result.cursor;await this.call('sync.cache.set',{key:'cursor',value:cursor});
      if(!result.has_more){await this.save([...conflicts.values()]);return;}
    }
    throw Error('이번 동기화의 조회 한도에 도달했습니다. 다음 동기화에서 이어집니다.');
  }
}
