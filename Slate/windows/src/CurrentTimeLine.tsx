import {useEffect,useState} from 'react';
import {dateKey} from './domain';
import {MINUTE_HEIGHT,minuteLabel} from './timetable';

const rgb=(value:string)=>{const hex=value.trim().replace('#','');return hex.length===6?[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)):[128,128,128];};
const luminance=(c:number[])=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
const contrast=(a:number[],b:number[])=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
function lineColors(){
 const style=getComputedStyle(document.documentElement),surface=rgb(style.getPropertyValue('--surface')),accent=rgb(style.getPropertyValue('--accent'));
 const palette=['#c22655','#1761d1','#007c78','#8d39c5','#f978a9','#46dce3','#ffe36c','#ffffff','#151515'];
 const eligible=palette.filter(c=>contrast(rgb(c),surface)>=3);
 const color=eligible.sort((a,b)=>{const distance=(c:string)=>rgb(c).reduce((s,v,i)=>s+(v-accent[i])**2,0);return distance(b)-distance(a);})[0]??'#c22655';
 return {color,ink:contrast(rgb(color),[255,255,255])>=4.5?'#ffffff':'#111111'};
}
export function useCurrentTimeColors(){
 const [colors,setColors]=useState(lineColors);
 useEffect(()=>{const observer=new MutationObserver(()=>setColors(lineColors()));observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','style','class']});return()=>observer.disconnect();},[]);
 return colors;
}
export function CurrentTimeLine({date}:{date:string}){
 const [now,setNow]=useState(()=>new Date()),colors=useCurrentTimeColors();
 useEffect(()=>{const update=()=>setNow(new Date()),timer=setInterval(update,10000);window.addEventListener('focus',update);document.addEventListener('visibilitychange',update);return()=>{clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);};},[]);
 if(date!==dateKey(now))return null;
 const minute=now.getHours()*60+now.getMinutes(),label=minuteLabel(minute);
 return <div className="timetable-now" role="img" aria-label={`현재 시간 ${label}`} style={{position:'absolute',top:minute*MINUTE_HEIGHT,left:0,right:0,height:1,background:colors.color,zIndex:12,pointerEvents:'none',boxShadow:'none'}}><span style={{position:'absolute',left:-3,top:-2,width:5,height:5,borderRadius:'50%',background:colors.color,border:'1px solid var(--surface)'}}/><span style={{position:'absolute',left:-54,bottom:4,padding:'2px 3px',borderRadius:5,background:colors.color,color:colors.ink,fontSize:10,fontWeight:700,whiteSpace:'nowrap'}}>{label}</span></div>;
}
