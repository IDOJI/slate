import type {Change,Snapshot,Task} from './types';
import {restoreTask} from './domain';

export interface CompletionEntry {readonly id:number;readonly taskId:string;readonly completedAt:string;readonly deleted?:readonly {id:string;at:string}[]}
export interface CompletionUndoPlan {entry:CompletionEntry;changes:Change[]}

/** Session-local successful completions. Planning never consumes a valid undo. */
export class CompletionHistory {
  private entries:CompletionEntry[]=[];
  private nextId=1;
  private readonly capacity:number;

  constructor(maxEntries=100){
    if(!Number.isInteger(maxEntries)||maxEntries<1||maxEntries>100)throw new RangeError('완료 기록 수는 1~100 사이의 정수여야 합니다.');
    this.capacity=maxEntries;
  }

  get size(){return this.entries.length;}

  recordDeletion(deleted:{id:string;at:string}[]):void{
    if(!deleted.length)return;
    this.entries.push({id:this.nextId++,taskId:deleted[0].id,completedAt:'',deleted:deleted.map(t=>({...t}))});
    if(this.entries.length>this.capacity)this.entries.splice(0,this.entries.length-this.capacity);
  }

  // Call only after the completion mutation has been saved successfully.
  record(taskId:string,completedAt:string):void{
    if(!taskId||!completedAt||this.entries.some(entry=>entry.taskId===taskId&&entry.completedAt===completedAt))return;
    this.entries.push({id:this.nextId++,taskId,completedAt});
    if(this.entries.length>this.capacity)this.entries.splice(0,this.entries.length-this.capacity);
  }

  planUndo(snapshot:Snapshot):CompletionUndoPlan|null{
    while(this.entries.length){
      const entry=this.entries.at(-1)!,task=snapshot.tasks.find(task=>task.id===entry.taskId);
      if(entry.deleted){
        const changes=entry.deleted.flatMap(record=>{const current=snapshot.tasks.find(t=>t.id===record.id&&t.deletedAt===record.at);return current?restoreTask(snapshot,current):[];});
        if(!changes.length){this.entries.pop();continue;}
        return {entry:{...entry,deleted:entry.deleted.map(t=>({...t})),taskId:changes[0].value.id},changes};
      }
      const valid=task&&!task.deletedAt&&task.completedAt===entry.completedAt&&
        snapshot.categories.some(category=>category.id===task.categoryId&&!category.deletedAt)&&
        (!task.sectionId||snapshot.sections.some(section=>section.id===task.sectionId&&section.categoryId===task.categoryId&&!section.deletedAt));
      if(!valid){this.entries.pop();continue;}
      const restored:Task={...task,completedAt:null,updatedAt:new Date().toISOString()};
      return {entry:{...entry},changes:[{entity:'tasks',value:restored}]};
    }
    return null;
  }

  // Commit only after the returned changes were saved; failures can retry planUndo.
  commitUndo(entry:CompletionEntry):void{
    this.entries=this.entries.filter(current=>current.id!==entry.id||current.completedAt!==entry.completedAt||(current.deleted?!entry.deleted||!current.deleted.some(t=>t.id===entry.taskId):current.taskId!==entry.taskId));
  }
}
