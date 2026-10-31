import {t as tr,localeTag} from './i18n';
import type {CSSProperties} from 'react';
import {ddayCategoryColors} from './ddayCalendarModel';
import type {Category,Task} from './types';

export function DdayGroupTabs({tasks,countTasks=tasks,categories,group,onChange,controls,onAdd,addDisabled}:{tasks:Task[];countTasks?:Task[];categories:Category[];group:string;onChange:(id:string)=>void;controls:string;onAdd:()=>void;addDisabled:boolean}){
  const colors=ddayCategoryColors(categories);
  const groups=categories.filter(category=>category.id===group||tasks.some(task=>task.categoryId===category.id)).sort((a,b)=>a.name.localeCompare(b.name,localeTag(),{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
  return <aside className="dday-group-toolbar dday-group-rail"><div className="timeline-group-tabs" role="tablist" aria-orientation="vertical" aria-label={tr('타임라인 그룹')} onKeyDown={event=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const tabs=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')],index=tabs.indexOf(document.activeElement as HTMLButtonElement),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(['ArrowUp','ArrowLeft'].includes(event.key)?-1:1)+tabs.length)%tabs.length;tabs[next]?.focus();tabs[next]?.click();
  }}><button type="button" data-dday-group-id="all" role="tab" tabIndex={group==='all'?0:-1} aria-selected={group==='all'} aria-controls={controls} onClick={()=>onChange('all')}><span>{tr('전체')}</span><small>{countTasks.length}</small></button>{groups.map(category=><button key={category.id} data-dday-group-id={category.id} title={category.name} type="button" role="tab" tabIndex={group===category.id?0:-1} aria-selected={group===category.id} aria-controls={controls} style={{'--timeline-group-color':colors.get(category.id)??'var(--accent)'} as CSSProperties} onClick={()=>onChange(category.id)}><span>{category.name}</span><small>{countTasks.filter(task=>task.categoryId===category.id).length}</small></button>)}</div><button type="button" className="dday-group-add" disabled={addDisabled} aria-label={tr('D-Day 추가')} title={tr('선택한 탭에 D-Day 추가')} onClick={onAdd}><span aria-hidden="true">＋</span>{tr('D-Day 추가')}<kbd>{window.webkit?.messageHandlers?.slate?'⌘N':'Ctrl N'}</kbd></button></aside>;
}
