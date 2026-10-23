import type {Category,Change,Snapshot} from './types';

// Preserve the original order inside existing synced category TEXT, as manual order
// already does. No task tombstones, sidecar records or server migration are needed.
export const PROJECT_LEGACY_PREFIX='~project-legacy-v1:';
export function projectLegacy(row:{sortKey:string}){
 const match=/^~project-legacy-v1:(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)\|(.+)$/u.exec(row.sortKey);
 return match&&Number.isFinite(Date.parse(match[1]))&&new Date(match[1]).toISOString()===match[1]?{at:match[1],order:match[2]}:null;
}
export const isLegacyProject=(row:{sortKey:string})=>!!projectLegacy(row);
export const PROJECT_COLORS=[{id:'blue',hex:'#4772d8',hue:223},{id:'indigo',hex:'#7167c9',hue:246},{id:'teal',hex:'#188682',hue:178},{id:'green',hex:'#4b8b62',hue:142},{id:'gold',hex:'#b68a18',hue:44},{id:'orange',hex:'#c7753d',hue:25},{id:'rose',hex:'#bd5d7e',hue:340},{id:'slate',hex:'#758296',hue:215}] as const;
export type ProjectColor=typeof PROJECT_COLORS[number]['id'];
const styleKey=(row:{sortKey:string})=>projectLegacy(row)?.order??row.sortKey;
function colorInfo(row:{sortKey:string}){const match=/^~project-color-v1:([a-z]+)\|(.+)$/u.exec(styleKey(row));return match&&PROJECT_COLORS.some(color=>color.id===match[1])?{id:match[1] as ProjectColor,order:match[2]}:null;}
export const projectColor=(row:{sortKey:string})=>PROJECT_COLORS.find(color=>color.id===colorInfo(row)?.id)??null;
export const projectOrderKey=(row:{sortKey:string})=>colorInfo(row)?.order??styleKey(row);
export function withProjectOrder(row:{sortKey:string},order:string){const color=projectColor(row),legacy=projectLegacy(row),styled=color?'~project-color-v1:'+color.id+'|'+order:order;return legacy?PROJECT_LEGACY_PREFIX+legacy.at+'|'+styled:styled;}
export function setProjectColor(data:Snapshot,id:string,color:ProjectColor|null):Change[]{const row=data.categories.find(row=>row.id===id&&!row.deletedAt);if(!row)throw Error('프로젝트를 찾을 수 없습니다.');if(isLegacyProject(row))throw Error('레거시 프로젝트는 복원한 뒤 수정할 수 있습니다.');if(color!==null&&!PROJECT_COLORS.some(item=>item.id===color))throw Error('색상을 선택해 주세요.');if((projectColor(row)?.id??null)===color)return [];const sortKey=color?'~project-color-v1:'+color+'|'+projectOrderKey(row):projectOrderKey(row);if(sortKey.length>512)throw Error('프로젝트의 저장 정보를 확인해 주세요.');return [{entity:'categories',value:{...row,sortKey,updatedAt:new Date().toISOString()}}];}
export function workspaceData(data:Snapshot):Snapshot{
 const hidden=new Set(data.categories.filter(row=>!row.deletedAt&&isLegacyProject(row)).map(row=>row.id));
 return {...data,categories:data.categories.filter(row=>!hidden.has(row.id)),sections:data.sections.filter(row=>!hidden.has(row.categoryId)),tasks:data.tasks.filter(row=>!hidden.has(row.categoryId))};
}
export function setProjectLegacy(data:Snapshot,id:string,legacy:boolean):Change[]{
 const row=data.categories.find(row=>row.id===id&&!row.deletedAt);
 if(!row)throw Error('프로젝트를 찾을 수 없습니다.');
 if(id==='inbox'||id.startsWith('slate_'))throw Error('수집함은 레거시로 전환할 수 없습니다.');
 if(isLegacyProject(row)===legacy)return [];
 if(legacy&&data.tasks.some(task=>task.categoryId===id&&!task.deletedAt&&!task.completedAt))throw Error('아직 완료하지 않은 할 일이 있습니다. 모두 완료한 뒤 레거시로 전환하세요.');
 const now=new Date().toISOString(),sortKey=legacy?PROJECT_LEGACY_PREFIX+now+'|'+row.sortKey:styleKey(row);
 if(sortKey.length>512)throw Error('프로젝트의 저장 정보를 확인해 주세요.');
 return [{entity:'categories',value:{...row,sortKey,updatedAt:now}}];
}
export function legacyProjects(rows:Category[]){return rows.filter(row=>!row.deletedAt&&isLegacyProject(row)).sort((a,b)=>a.name.localeCompare(b.name,'ko',{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));}
