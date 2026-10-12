import {useRef} from 'react';
import {t as tr} from './i18n';
import {parseQuickInput} from './quickInput';
import {ddayCreationError} from './ddayCreation';
import type {Category} from './types';
import './dday-create.css';

type Props={title:string;deadlineDate:string;categoryId:string;categories:Category[];today:string;saving:boolean;onTitle:(title:string)=>void;onDate:(date:string)=>void;onSubmit:()=>void;onCancel:()=>void};
export function DdayCreateInput({title,deadlineDate,categoryId,categories,today,saving,onTitle,onDate,onSubmit,onCancel}:Props){
 const input=useRef<HTMLInputElement>(null),parsed=parseQuickInput(title,categories,today),error=ddayCreationError(title,deadlineDate,categories,today),canSave=!!parsed.title.trim()&&!error&&!saving;
 const category=parsed.newCategoryName??categories.find(c=>c.id===(parsed.categoryId??categoryId)&&!c.deletedAt)?.name??tr('수집함');
 return <form className="dday-create" aria-label={tr('D-Day 추가')} aria-busy={saving} onSubmit={e=>{e.preventDefault();if(canSave)onSubmit();}} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229){if(e.key==='Enter')e.preventDefault();return;}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!saving)onCancel();}if(e.key==='Enter'&&e.repeat)e.preventDefault();}}>
  <div className="dday-create-heading"><strong>{tr('새 D-Day')}</strong><small>{category}</small><button type="button" className="icon-button" aria-label={tr('D-Day 추가 취소')} disabled={saving} onClick={onCancel}>×</button></div>
  <input ref={input} autoFocus className="dday-create-title" aria-label={tr('D-Day 제목')} placeholder={tr('기억하고 싶은 날')} value={title} maxLength={2000} disabled={saving} onChange={e=>onTitle(e.target.value)}/>
  <div className="dday-create-actions"><label><span>{tr('기준일')}</span><input aria-label={tr('새 D-Day 기준일')} type="date" min="1000-01-01" max="9999-12-31" value={deadlineDate} disabled={saving} onChange={e=>onDate(e.target.value)}/></label><button type="submit" className="mini primary" disabled={!canSave}>{saving?tr('저장 중…'):tr('추가 ↵')}</button></div>
  {parsed.deadlineDate&&parsed.deadlineDate!==deadlineDate&&<small className="dday-create-preview">D-Day · {parsed.deadlineDate}</small>}
  {error&&<p className="dday-create-error" role="alert">{tr(error)}</p>}
 </form>;
}
