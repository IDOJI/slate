import type {Category} from './types';

export type TimetableTone='light'|'dark';
export function timetableTone(surface:string):TimetableTone{
  const value=surface.trim(),hex=value.replace('#','');
  const rgb=value.startsWith('#')?(hex.length===3?[...hex].map(c=>parseInt(c+c,16)):[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16))):value.match(/[\d.]+/g)?.slice(0,3).map(Number);
  if(!rgb||rgb.some(n=>!Number.isFinite(n)))return 'light';
  return rgb.reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0)<128?'dark':'light';
}
export function timetableCategoryColor(hue:number,tone:TimetableTone){
  const dark=tone==='dark';
  return {'--task-group-color':`hsl(${hue} 80% ${dark?70:28}%)`,
    '--task-group-bg':`hsl(${hue} ${dark?52:70}% ${dark?23:83}%)`,
    '--task-group-hover':`hsl(${hue} ${dark?52:70}% ${dark?28:78}%)`,
    '--task-group-ink':dark?'#ffffff':'#172236'};
}
export function timetableCategoryColors(categories:Category[],tone:TimetableTone){
  // Renaming/reordering categories never changes their color; tombstones retain their ranks.
  const ordered=categories.filter(c=>!c.id.startsWith('slate_')).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id,'en'));
  return new Map(ordered.map((category,index)=>[category.id,timetableCategoryColor(Math.round((213+index*137.508)%360*10)/10,tone)]));
}
