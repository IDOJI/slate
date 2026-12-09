import {addDays,dayDifference} from './domain';
import type {Task} from './types';
export function timelineScale(tasks:Task[],today:string){
 const offsets=tasks.filter(t=>t.deadlineDate).map(t=>dayDifference(t.deadlineDate!,today));
 const min=Math.min(0,...offsets);
 // Fit the visible references exactly, keeping today on the axis. Empty/today-only
 // groups need a nonzero fallback, but nearby targets must not inherit a wider range.
 const max=offsets.length?Math.max(0,...offsets)||(min===0?1:0):7,span=max-min;
 const position=(days:number)=>6+88*(days-min)/span;
 const tickCount=span<12?3:5;
 const ticks=[...new Set(Array.from({length:tickCount},(_,i)=>Math.round(min+span*i/(tickCount-1))))].map(days=>({days,date:addDays(today,days),position:position(days)}));
 return {min,max,position,ticks,zero:position(0)};
}
