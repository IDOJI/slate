import {useState} from 'react';
import type {Snapshot} from './types';
import {sidebarCategories} from './categoryOrder';
import {sidebarLists,normalizeOrganizationName} from './organizationModel';
import {legacyProjects,projectLegacy} from './projectLifecycle';
import {V2Dialog} from './V2Dialog';
import {t as tr,localeTag} from './i18n';
export function OrganizationManager({data,onClose,onAdd,onRename,onSelect,onLegacy,onActivity}:{data:Snapshot;onClose:()=>void;onAdd:(kind:'category'|'section',parent?:string)=>void;onRename:(kind:'category'|'section',id:string,parent?:string)=>void;onSelect:(area:string,list?:string)=>void;onLegacy:(id:string,legacy:boolean)=>Promise<void>;onActivity:(id:string)=>void}){
 const [tab,setTab]=useState<'active'|'legacy'>('active'),[query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const legacy=legacyProjects(data.categories),rows=(tab==='legacy'?legacy:sidebarCategories(data.categories)).filter(row=>normalizeOrganizationName(row.name).includes(normalizeOrganizationName(query)));
 async function change(id:string,archive:boolean){if(busy)return;setBusy(true);setError('');try{await onLegacy(id,archive);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <V2Dialog title={tr('영역·목록 관리')} onClose={onClose} className="organization-manager" busy={busy}>
  <div className="project-manager-toolbar"><div className="project-lifecycle-tabs" role="tablist" aria-label={tr('프로젝트 상태')}><button type="button" role="tab" aria-selected={tab==='active'} disabled={busy} onClick={()=>{setTab('active');setError('');}}>{tr('진행 중')}</button><button type="button" role="tab" aria-selected={tab==='legacy'} disabled={busy} onClick={()=>{setTab('legacy');setError('');}}>{tr('레거시')} <small>{legacy.length}</small></button></div>{tab==='active'&&<button className="secondary" disabled={busy} onClick={()=>onAdd('category')}>＋ {tr('영역 추가')}</button>}</div>
  <input className="project-manager-search" type="search" aria-label={tr('프로젝트 관리 검색')} placeholder={tr('프로젝트 이름 검색…')} value={query} disabled={busy} onChange={event=>setQuery(event.target.value)}/>
  {tab==='legacy'&&<p className="hint">{tr('완료된 프로젝트와 할 일·기록을 보관합니다. 일반 검색에서는 표시하지 않습니다.')}</p>}
  {error&&<p role="alert" className="inline-error">{tr(error)}</p>}
  <div className="project-management-content">{rows.map(area=>{const tasks=data.tasks.filter(task=>task.categoryId===area.id&&!task.deletedAt),remaining=tasks.filter(task=>!task.completedAt).length;return <section key={area.id} data-managed-project-id={area.id}>
   <div className="organization-management-row">{tab==='active'?<button disabled={busy} onClick={()=>onSelect(area.id)}><strong>{area.name}</strong></button>:<strong className="legacy-project-name">{area.name}</strong>}<small>{tr('완료 {0}/{1}',tasks.length-remaining,tasks.length)}</small>
    {tab==='active'?<><button className="text-button" disabled={busy} onClick={()=>onRename('category',area.id)}>{tr('이름 변경')}</button><button className="text-button" disabled={busy} onClick={()=>onAdd('section',area.id)}>＋ {tr('목록 추가')}</button><button className="text-button" disabled={busy} onClick={()=>void change(area.id,true)}>{tr('레거시로 보관')}</button></>:<><button className="text-button" disabled={busy} onClick={()=>onActivity(area.id)}>{tr('활동 기록')}</button><button className="secondary" disabled={busy} aria-label={tr('{0} 프로젝트 복원',area.name)} onClick={()=>void change(area.id,false)}>{tr('복원')}</button></>}
   </div>
   {tab==='active'?sidebarLists(data.sections,area.id).map(list=><div key={list.id} className="organization-management-row organization-management-list"><button disabled={busy} onClick={()=>onSelect(area.id,list.id)}>{list.name}</button><small>{tasks.filter(task=>task.sectionId===list.id&&!task.completedAt).length}</small><button className="text-button" disabled={busy} onClick={()=>onRename('section',list.id,area.id)}>{tr('이름 변경')}</button></div>):<><time className="legacy-project-date">{tr('레거시 보관 · {0}',new Date(projectLegacy(area)!.at).toLocaleDateString(localeTag()))}</time><details className="legacy-project-tasks"><summary>{tr('보관된 할 일 {0}개',tasks.length)}</summary><ul>{tasks.map(task=><li key={task.id}><span aria-hidden="true">{task.completedAt?'✓':'○'}</span><span>{task.title}{task.sectionId&&<small>{data.sections.find(list=>list.id===task.sectionId)?.name}</small>}</span></li>)}</ul></details></>}
  </section>;})}{!rows.length&&<p className="hint">{tr(tab==='legacy'?'레거시 프로젝트가 없습니다.':'검색 결과가 없습니다.')}</p>}</div>
 </V2Dialog>;
}
