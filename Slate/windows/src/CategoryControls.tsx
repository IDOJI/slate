import {t as tr,localeTag} from './i18n';
import {useEffect,useLayoutEffect,useRef} from 'react';
import type {Category,Snapshot} from './types';

export function CategoryContextMenu({category,x,y,onRename,onDelete,onClose}:{category:Category;x:number;y:number;onRename:()=>void;onDelete:()=>void;onClose:()=>void}){
  const menu=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{const element=menu.current!;const box=element.getBoundingClientRect();element.style.left=`${Math.max(8,Math.min(x,innerWidth-box.width-8))}px`;element.style.top=`${Math.max(8,Math.min(y,innerHeight-box.height-8))}px`;element.querySelector<HTMLButtonElement>('button')?.focus();},[x,y]);
  useEffect(()=>{const outside=(e:PointerEvent)=>{if(!menu.current?.contains(e.target as Node))onClose();};const close=()=>onClose();window.addEventListener('pointerdown',outside);window.addEventListener('resize',close);return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('resize',close);};},[onClose]);
  return <div ref={menu} className="category-context-menu" role="menu" aria-label={tr("{0} 카테고리 메뉴", category.name)} style={{left:x,top:y}} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{
    e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}
    if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();const buttons=Array.from(menu.current!.querySelectorAll('button'));const index=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length]?.focus();}
  }}><div className="context-category-name">{category.name}</div><button role="menuitem" onClick={onRename}><span>{tr("Rename")}</span><small>{tr("이름 변경")}</small></button><button role="menuitem" className="context-delete" onClick={onDelete}><span>{tr("Delete")}</span><small>{tr("휴지통으로 이동")}</small></button></div>;
}

export function ConfirmCategoryDelete({category,data,busy,onCancel,onConfirm}:{category:Category;data:Snapshot;busy:boolean;onCancel:()=>void;onConfirm:()=>void}){
  const sections=data.sections.filter(s=>s.categoryId===category.id&&!s.deletedAt).length;
  const tasks=data.tasks.filter(t=>t.categoryId===category.id&&!t.deletedAt).length;
  const dialog=useRef<HTMLDivElement>(null);
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onCancel();}}><div ref={dialog} className="dialog compact delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="category-delete-title" aria-describedby="category-delete-description" onKeyDown={e=>{
    if(e.key==='Escape'&&!busy){e.stopPropagation();onCancel();}
    if(e.key==='Tab'){const buttons=Array.from(dialog.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===buttons.at(-1)){e.preventDefault();buttons[0]?.focus();}}
  }}><div className="delete-confirm-icon" aria-hidden="true">⌫</div><h2 id="category-delete-title">{tr("카테고리를 삭제할까요?")}</h2><p className="delete-category-name">{category.name}</p><p id="category-delete-description">{tr("섹션 ")}<strong>{sections}{tr("개")}</strong>{tr("와 할 일 ")}<strong>{tasks}{tr("개")}</strong>{tr("를 함께 휴지통으로 옮깁니다.")}<br/>{tr("휴지통에서 카테고리 전체를 복원할 수 있습니다.")}</p><div className="button-row"><button className="secondary" autoFocus disabled={busy} onClick={onCancel}>{tr("취소")}</button><button className="danger-button" disabled={busy} onClick={onConfirm}>{tr("휴지통으로 이동")}</button></div></div></div>;
}

export function TrashGroups({data,busy,onRestore}:{data:Snapshot;busy:boolean;onRestore:(entity:'categories'|'sections',id:string)=>void}){
  const categories=data.categories.filter(c=>c.deletedAt&&c.id!=='inbox');
  const sections=data.sections.filter(s=>s.deletedAt&&data.categories.some(c=>c.id===s.categoryId&&!c.deletedAt));
  if(!categories.length&&!sections.length)return null;
  return <section className="trash-groups" aria-label={tr("휴지통의 카테고리와 섹션")}><div className="trash-introduction"><strong>{tr("분류와 할 일을 함께 복원하세요")}</strong><p>{tr("삭제한 카테고리·섹션은 이곳에 보관됩니다. 원래 이름과 순서를 유지해 복원합니다.")}</p></div>{categories.length>0&&<h2>{tr("카테고리 ")}<span>{categories.length}</span></h2>}{categories.map(c=><div key={c.id} className="trash-group-card"><div className="trash-group-symbol" aria-hidden="true">▣</div><div><strong>{c.name}</strong><small>{tr("섹션 ")}{data.sections.filter(s=>s.categoryId===c.id&&s.deletedAt===c.deletedAt).length}{tr("개 · 할 일 ")}{data.tasks.filter(t=>t.categoryId===c.id&&t.deletedAt===c.deletedAt).length}{tr("개")}</small></div><button className="secondary" disabled={busy} aria-label={tr("{0} 카테고리 복원", c.name)} onClick={()=>onRestore('categories',c.id)}>{tr("카테고리 복원")}</button></div>)}{sections.length>0&&<h2>{tr("섹션 ")}<span>{sections.length}</span></h2>}{sections.map(s=><div key={s.id} className="trash-group-card"><div className="trash-group-symbol" aria-hidden="true">≡</div><div><strong>{s.name}</strong><small>{data.categories.find(c=>c.id===s.categoryId)?.name} {tr(" · 할 일 ")}{data.tasks.filter(t=>t.sectionId===s.id&&t.deletedAt===s.deletedAt).length}{tr("개")}</small></div><button className="secondary" disabled={busy} aria-label={tr("{0} 섹션 복원", s.name)} onClick={()=>onRestore('sections',s.id)}>{tr("섹션 복원")}</button></div>)}</section>;
}
