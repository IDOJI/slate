import {useEffect,useState} from 'react';
import snapshot from './koreanHolidays.snapshot.json';

export const HOLIDAY_URL='https://raw.githubusercontent.com/hyunbinseo/holidays-kr/main/public/basic.json';
export type HolidayData=Record<string,Record<string,string[]>>;
export function parseHolidays(value:unknown):HolidayData{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('공휴일 자료 형식 오류');
  const result:HolidayData={};
  for(const [year,dates] of Object.entries(value)){
    if(!/^\d{4}$/.test(year)||!dates||typeof dates!=='object'||Array.isArray(dates))throw Error('공휴일 연도 오류');
    const entries=Object.entries(dates);if(!entries.length||entries.length>366)throw Error('공휴일 목록 오류');
    result[year]={};
    for(const [day,names] of entries){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day.slice(0,4)!==year||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||!Array.isArray(names)||!names.length||names.length>10||names.some(n=>typeof n!=='string'||!n.trim()||n.length>100))throw Error('공휴일 날짜 오류');
      result[year][day]=names;
    }
  }
  if(!Object.keys(result).length)throw Error('공휴일 자료 없음');return result;
}
const bundled=parseHolidays(snapshot),key='slate.kr-holidays.v1';
export function useKoreanHolidays(){
  const [state,setState]=useState(()=>{
    try{const cached=JSON.parse(localStorage.getItem(key)||'null');if(cached&&Number.isFinite(cached.checkedAt)&&cached.checkedAt<=Date.now())return {data:{...bundled,...parseHolidays(cached.data)},checkedAt:cached.checkedAt as number,error:''};}catch{}
    return {data:bundled,checkedAt:0,error:''};
  });
  const [attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!attempt&&Date.now()-state.checkedAt<86400000)return;
    let alive=true;const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);setBusy(true);
    void (async()=>{
      try{
        const response=await fetch(HOLIDAY_URL,{signal:controller.signal,cache:'no-cache',credentials:'omit'});if(!response.ok)throw Error('연결 실패');
        const text=await response.text();if(text.length>1000000)throw Error('자료 크기 오류');const incoming=parseHolidays(JSON.parse(text));
        if(alive)setState(previous=>{const next={data:{...previous.data,...incoming},checkedAt:Date.now(),error:''};try{localStorage.setItem(key,JSON.stringify(next));}catch{}return next;});
      }catch{if(alive)setState(previous=>({...previous,error:'공휴일 갱신 실패 · 저장된 자료 표시'}));}
      finally{clearTimeout(timeout);if(alive)setBusy(false);}
    })();
    return()=>{alive=false;clearTimeout(timeout);controller.abort();};
  },[attempt]);
  useEffect(()=>{const retry=()=>setAttempt(n=>n+1);window.addEventListener('online',retry);const timer=setInterval(retry,86400000);return()=>{window.removeEventListener('online',retry);clearInterval(timer);};},[]);
  return {...state,busy,refresh:()=>setAttempt(n=>n+1)};
}
