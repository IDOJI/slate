import {useSyncExternalStore} from 'react';
import {bridge} from './bridge';
import translations from './locales/ui.json';

export const LANGUAGES=[{id:'ko',name:'한국어'},{id:'en',name:'English'},{id:'ja',name:'日本語'},{id:'zh-CN',name:'简体中文'}] as const;
export type Language=typeof LANGUAGES[number]['id'];
type State={language:Language;error:string};
const valid=(value:unknown):value is Language=>LANGUAGES.some(item=>item.id===value);
const normalize=(key:string)=>key.trim().replace(/\s+/g,' ');
// Presentation only: existing IDs, user-created names and translation keys stay intact.
const glossary=(text:string,lang:Language)=>lang==='ko'?text.replaceAll('아이젠하워 매트릭스','매트릭스').replaceAll('카테고리','프로젝트').replaceAll('영역','프로젝트').replaceAll('섹션','그룹').replaceAll('목록','그룹').replace(/^분류$/,'소속').replaceAll('미분류','분류 대기'):lang==='en'?text.replaceAll('Eisenhower Matrix','Matrix').replaceAll('Categories','Projects').replaceAll('categories','projects').replaceAll('Category','Project').replaceAll('category','project').replaceAll('Areas','Projects').replaceAll('areas','projects').replaceAll('Area','Project').replaceAll('area','project').replaceAll('Sections','Groups').replaceAll('sections','groups').replaceAll('Section','Group').replaceAll('section','group').replace(/\bLists\b/g,'Groups').replace(/\blists\b/g,'groups').replace(/\bList\b/g,'Group').replace(/\blist\b/g,'group'):lang==='ja'?text.replaceAll('カテゴリー','プロジェクト').replaceAll('カテゴリ','プロジェクト').replaceAll('エリア','プロジェクト').replaceAll('セクション','グループ').replace(/(?<!チェック)リスト/g,'グループ'):text.replaceAll('类别','项目').replaceAll('区域','项目').replaceAll('领域','项目').replaceAll('列表','分组');
export function createLanguageSettings(storage:{read:()=>Promise<unknown>;write:(language:Language)=>Promise<void>;apply:(language:Language)=>void}){
 let state:State={language:'ko',error:''},committed:Language='ko',initialized=false,revision=0,queue:Promise<void>=Promise.resolve();
 const listeners=new Set<()=>void>(),publish=(next:State)=>{state=next;storage.apply(next.language);listeners.forEach(listener=>listener());};
 return {
  getState:()=>state,subscribe:(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};},
  initialize:()=>{if(initialized)return queue;initialized=true;const start=revision;queue=queue.then(async()=>{try{const saved=await storage.read();committed=valid(saved)?saved:'ko';if(start===revision)publish({language:committed,error:''});}catch{if(start===revision)publish({...state,error:'언어 설정을 불러오지 못했습니다.'});}});return queue;},
  setLanguage:(language:Language)=>{if(!valid(language))return queue;const request=++revision;publish({language,error:''});queue=queue.then(async()=>{try{await storage.write(language);committed=language;}catch{if(request===revision)publish({language:committed,error:'언어 설정을 저장하지 못했습니다.'});}});return queue;},
  flush:async()=>{let current;do{current=queue;await current;}while(current!==queue);},
 };
}
let language:Language='ko';
const settings=createLanguageSettings({read:()=>bridge('settings.get',{key:'ui.language'}),write:value=>bridge('settings.set',{key:'ui.language',value}),apply:value=>{language=value;if(typeof document!=='undefined')document.documentElement.lang=value;}});
export function useLanguage(){const state=useSyncExternalStore(settings.subscribe,settings.getState,settings.getState);return {...state,setLanguage:settings.setLanguage};}
export const initializeLanguage=settings.initialize,flushLanguageSettings=settings.flush;
export const localeTag=()=>({ko:'ko-KR',en:'en-US',ja:'ja-JP','zh-CN':'zh-CN'}[language]);
export const weekdayLabels=(mondayFirst=false)=>Array.from({length:7},(_,i)=>new Date(2026,0,4+i+(mondayFirst?1:0),12).toLocaleDateString(localeTag(),{weekday:'short'}));
export function t(source:string,...values:unknown[]):string{
 const key=normalize(source),entry=Object.hasOwn(translations,key)?(translations as Record<string,string[]>)[key]:undefined,index=language==='en'?0:language==='ja'?1:2;
 if(!entry&&!values.length)return glossary(source,language);
 const prefix=source.match(/^\s*/)?.[0]??'',suffix=source.match(/\s*$/)?.[0]??'';
 const translated=language==='ko'||!entry?source:prefix+entry[index]+suffix;
 return glossary(translated,language).replace(/\{(\d+)\}/g,(_,index)=>String(values[Number(index)]??''));
}
