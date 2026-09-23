export type Attachment={id:string;taskId:string;name:string;mime:string;size:number;createdAt:string;data:string};
const KEY='slate.attachments.v1';
export function loadAttachments():Attachment[]{try{return typeof localStorage==='undefined'?[]:JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return[]}}
export function saveAttachments(items:Attachment[]){if(typeof localStorage!=='undefined')localStorage.setItem(KEY,JSON.stringify(items));}
export function formatBytes(n:number){if(n<1024)return `${n} B`;if(n<1024*1024)return `${(n/1024).toFixed(1)} KB`;if(n<1024*1024*1024)return `${(n/1024/1024).toFixed(1)} MB`;return `${(n/1024/1024/1024).toFixed(1)} GB`}
export function sortAttachments(items:Attachment[]){return [...items].sort((a,b)=>b.size-a.size)}
