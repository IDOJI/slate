import {useState} from 'react';
import {PROJECT_COLORS,projectColor,type ProjectColor} from './projectLifecycle';
import type {Category} from './types';
import {V2Dialog} from './V2Dialog';
import {t as tr} from './i18n';
export function ProjectColorPicker({project,onSave,onClose}:{project:Category;onSave:(color:ProjectColor|null)=>Promise<void>;onClose:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const selected=projectColor(project)?.id??null;
 async function save(color:ProjectColor|null){if(busy)return;setBusy(true);setError('');try{await onSave(color);onClose();}catch(error){setError((error as Error).message);}finally{setBusy(false);}}
 return <V2Dialog title={tr('프로젝트 색상')} onClose={onClose} busy={busy}><p>{project.name}</p><div className="project-color-options">{PROJECT_COLORS.map(color=><button key={color.id} className="project-color-option" type="button" aria-label={tr('프로젝트 색상 {0}',tr(({blue:'파랑',indigo:'보라',teal:'청록',green:'초록',gold:'노랑',orange:'주황',rose:'분홍',slate:'회색'})[color.id]))} aria-pressed={selected===color.id} disabled={busy} style={{backgroundColor:color.hex}} onClick={()=>void save(color.id)}>{selected===color.id?'✓':''}</button>)}</div><button className="secondary" disabled={busy} onClick={()=>void save(null)}>{tr('기본 색상')}</button>{error&&<p className="inline-error" role="alert">{tr(error)}</p>}</V2Dialog>;
}
