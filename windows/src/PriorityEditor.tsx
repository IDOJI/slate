import {useState} from 'react';
import {t as tr} from './i18n';
import {taskPriorityValue} from './eisenhowerModel';
import {UNCLASSIFIED_PRIORITY,type PriorityValue} from './priorityValue';
import type {Task} from './types';
import './eisenhower.css';

export function PriorityEditor({task,disabled=false,onChange}:{task:Task;disabled?:boolean;onChange:(value:PriorityValue,expected:PriorityValue)=>Promise<void>}) {
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),value=taskPriorityValue(task);
 async function save(next:PriorityValue){if(saving||disabled)return;const focused=document.activeElement;setSaving(true);setError('');try{await onChange(next,value);}catch{setError(tr('우선순위가 변경되었거나 저장하지 못했습니다. 최신 내용을 확인한 뒤 다시 시도해 주세요.'));}finally{setSaving(false);requestAnimationFrame(()=>{if(focused instanceof HTMLButtonElement&&focused.isConnected&&!focused.disabled&&document.activeElement===document.body)focused.focus({preventScroll:true});});}}
 return <section className="priority-editor" aria-label={tr('우선순위')} aria-busy={saving}>
  <div className="priority-editor-heading"><strong>{tr('우선순위')}</strong><button type="button" disabled={disabled||saving||(value.important===null&&value.urgent===null)} onClick={()=>void save({...UNCLASSIFIED_PRIORITY})}>{tr('분류 해제')}</button></div>
  {(['important','urgent'] as const).map(field=><div key={field} className="priority-flag"><span>{tr(field==='important'?'중요도':'긴급도')}</span><div role="group" aria-label={tr(field==='important'?'중요도':'긴급도')}>{([true,false] as const).map(flag=><button type="button" key={String(flag)} aria-pressed={value[field]===flag} disabled={disabled||saving} onClick={()=>void save({...value,[field]:flag})}>{tr(field==='important'?(flag?'중요':'덜 중요'):(flag?'긴급':'비긴급'))}</button>)}</div>{value[field]===null&&<small>{tr('판단 전')}</small>}</div>)}
  {error&&<p className="matrix-error" role="alert">{error}</p>}
 </section>;
}
