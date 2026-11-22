export const NAVIGATION_ORDER_KEY='slate.navigationOrder.v1';
export function normalizeNavigationOrder(value:unknown,available:readonly string[]):string[]{
 const allowed=new Set(available),seen=new Set<string>(),result:string[]=[];
 for(const id of [...(Array.isArray(value)?value:[]),...available])if(typeof id==='string'&&allowed.has(id)&&!seen.has(id)){seen.add(id);result.push(id);}
 // Insert the new tab beside Time Table in saved layouts until the user places it explicitly.
 if (Array.isArray(value) && !value.includes('study')) return moveNavigationItem(result,'study','timetable','after');
 return result;
}
export function loadNavigationOrder(available:readonly string[],storage?:Pick<Storage,'getItem'>):string[]{
 try{return normalizeNavigationOrder(JSON.parse((storage??localStorage).getItem(NAVIGATION_ORDER_KEY)??'null'),available);}catch{return [...available];}
}
export function moveNavigationItem(order:readonly string[],id:string,target:string,edge:'before'|'after'):string[]{
 if(id===target||!order.includes(id)||!order.includes(target))return [...order];
 const result=order.filter(value=>value!==id);result.splice(result.indexOf(target)+(edge==='after'?1:0),0,id);return result;
}
type ShortcutEvent=Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'metaKey'|'altKey'|'shiftKey'|'isComposing'>;
export function navigationShortcutIndex(event:ShortcutEvent):number|null{
 if(event.isComposing||!(event.ctrlKey||event.metaKey)||event.altKey)return null;
 const digit=/^(?:Digit|Numpad)([0-9])$/.exec(event.code)?.[1]??(/^[0-9]$/.test(event.key)?event.key:null);
 if(event.shiftKey)return digit==='1'||digit==='2'?9+Number(digit):null;
 return digit===null?null:digit==='0'?9:Number(digit)-1;
}
export function navigationShortcutLabel(index:number,modifier='Ctrl'):string{
 return index<9?`${modifier}+${index+1}`:index===9?`${modifier}+0`:index===10||index===11?`${modifier}+Shift+${index-9}`:'';
}
