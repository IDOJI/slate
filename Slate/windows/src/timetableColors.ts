import type {Category} from './types';

export type TimetableTone='light'|'dark';
export function timetableTone(surface:string):TimetableTone{
  const value=surface.trim(),hex=value.replace('#','');
  const rgb=value.startsWith('#')?(hex.length===3?[...hex].map(c=>parseInt(c+c,16)):[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16))):value.match(/[\d.]+/g)?.slice(0,3).map(Number);
  if(!rgb||rgb.some(n=>!Number.isFinite(n)))return 'light';
  return rgb.reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0)<128?'dark':'light';
}
// Independent pastel identities: project-family/manual colors belong to the sidebar.
const PASTEL_SATURATIONS=[64,72,58,68,62,70];
const PASTEL_LIGHTNESS={light:[87,89,85,88,86,90],dark:[79,82,78,81,80,83]};
export function timetableCategoryColor(hue:number,tone:TimetableTone,variant=0){
  const profile=((variant%6)+6)%6,saturation=PASTEL_SATURATIONS[profile],lightness=PASTEL_LIGHTNESS[tone][profile];
  return {'--task-group-color':`hsl(${hue} 65% ${tone==='dark'?30:28}%)`,
    '--task-group-bg':`hsl(${hue} ${saturation}% ${lightness}%)`,
    '--task-group-hover':`hsl(${hue} ${saturation}% ${lightness-3}%)`,
    '--task-group-ink':'#172236'};
}
export function timetableCategoryColors(categories:Category[],tone:TimetableTone){
  // Immutable creation/ID order includes archived/deleted projects so colors do not
  // depend on project names, family colors, manual order, theme accents or task dates.
  const ordered=categories.filter(c=>!c.id.startsWith('slate_')).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id,'en'));
  return new Map(ordered.map((category,index)=>[category.id,timetableCategoryColor(Math.round((213+index*137.508)%360*10)/10,tone,index)]));
}
