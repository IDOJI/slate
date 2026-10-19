import type {Snapshot} from './types';
import {sidebarCategories} from './categoryOrder';
import {sidebarLists} from './organizationModel';
import {V2Dialog} from './V2Dialog';
import {t as tr} from './i18n';
export function OrganizationManager({data,onClose,onAdd,onRename,onSelect}:{data:Snapshot;onClose:()=>void;onAdd:(kind:'category'|'section',parent?:string)=>void;onRename:(kind:'category'|'section',id:string,parent?:string)=>void;onSelect:(area:string,list?:string)=>void}){
 return <V2Dialog title={tr('영역·목록 관리')} onClose={onClose} className="organization-manager"><button className="secondary" onClick={()=>onAdd('category')}>＋ {tr('영역 추가')}</button><div>{sidebarCategories(data.categories).map(area=><section key={area.id}><div className="organization-management-row"><button onClick={()=>onSelect(area.id)}><strong>{area.name}</strong></button><button className="text-button" onClick={()=>onRename('category',area.id)}>{tr('이름 변경')}</button><button className="text-button" onClick={()=>onAdd('section',area.id)}>＋ {tr('목록 추가')}</button></div>{sidebarLists(data.sections,area.id).map(list=><div key={list.id} className="organization-management-row organization-management-list"><button onClick={()=>onSelect(area.id,list.id)}>{list.name}</button><small>{data.tasks.filter(t=>t.sectionId===list.id&&!t.deletedAt&&!t.completedAt).length}</small><button className="text-button" onClick={()=>onRename('section',list.id,area.id)}>{tr('이름 변경')}</button></div>)}</section>)}</div></V2Dialog>;
}
