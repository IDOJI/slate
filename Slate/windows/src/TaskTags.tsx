import {t as tr} from './i18n';
import './task-tags.css';
export function TaskTags({tags,onSelect,onRemove,disabled=false}:{tags:readonly string[];onSelect?:(tag:string)=>void;onRemove?:(tag:string)=>void;disabled?:boolean}){
 if(!tags.length)return null;
 return <div className="task-tags" role="list" aria-label={tr('태그')} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()} onKeyDown={e=>{if(['Enter',' '].includes(e.key))e.stopPropagation();}}>{tags.map(tag=><span className="task-tag" role="listitem" key={tag}>{onSelect?<button type="button" disabled={disabled} aria-label={tr('{0} 태그 검색',tag)} onClick={()=>onSelect(tag)}>#{tag}</button>:<span>#{tag}</span>}{onRemove&&<button type="button" className="tag-remove" disabled={disabled} aria-label={tr('{0} 태그 제거',tag)} onClick={()=>onRemove(tag)}>×</button>}</span>)}</div>;
}
