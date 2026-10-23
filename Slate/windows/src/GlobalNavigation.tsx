import {useId,useRef,useState,type ReactNode} from 'react';
import {t as tr} from './i18n';

type NavigationItem={id:string;label:string;icon:ReactNode;action:()=>void;selected?:boolean};
export function GlobalNavigation({items}:{items:NavigationItem[][]}){
 const bar=useRef<HTMLElement>(null),tooltipId=useId();
 const [hint,setHint]=useState<{id:string;label:string;x:number;y:number}|null>(null);
 function show(button:HTMLButtonElement,item:NavigationItem){const rect=button.getBoundingClientRect();setHint({id:item.id,label:item.label,x:Math.max(90,Math.min(window.innerWidth-90,rect.left+rect.width/2)),y:rect.bottom+7});}
 return <><nav ref={bar} className="global-toolbar" aria-label={tr('전역 메뉴')} onScroll={()=>setHint(null)} onKeyDown={event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();if(event.key==='Escape'){setHint(null);return;}
  const buttons=[...bar.current!.querySelectorAll<HTMLButtonElement>('button')],index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length]?.focus();
 }}><div className="global-navigation">
  {items.map((group,index)=><div key={index} className="global-navigation-group" role="group">{group.map(item=><button key={item.id} type="button" className="global-navigation-button" data-global-action={item.id} aria-label={item.label} aria-current={item.selected?'page':undefined} aria-describedby={hint?.id===item.id?tooltipId:undefined} onFocus={event=>show(event.currentTarget,item)} onBlur={()=>setHint(null)} onPointerEnter={event=>show(event.currentTarget,item)} onPointerLeave={()=>setHint(null)} onClick={()=>{setHint(null);item.action();}}><span aria-hidden="true">{item.icon}</span></button>)}</div>)}
 </div></nav>{hint&&<div id={tooltipId} className="navigation-tooltip" role="tooltip" style={{left:hint.x,top:hint.y}}>{hint.label}</div>}</>;
}
