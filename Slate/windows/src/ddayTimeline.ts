import {addDays,dayDifference} from './domain';
import type {Task} from './types';
export function timelineScale(tasks:Task[],today:string){
 const offsets=tasks.filter(t=>t.deadlineDate).map(t=>dayDifference(t.deadlineDate!,today));
 const min=Math.min(0,...offsets),max=Math.max(7,...offsets),span=max-min;
 const position=(days:number)=>6+88*(days-min)/span;
 const ticks=Array.from({length:5},(_,i)=>{const days=Math.round(min+span*i/4);return {days,date:addDays(today,days),position:position(days)};});
 return {min,max,position,ticks,zero:position(0)};
}
