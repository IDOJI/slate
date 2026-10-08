import {t as tr,localeTag} from './i18n';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {bridge} from './bridge';
import type {CompletionDisplay} from './types';

type SettingsBridge=<T>(method:string,args?:unknown)=>Promise<T>;
type PreferenceState={completionDisplay:CompletionDisplay;error:string};
const SETTING_KEY='ui.completedDisplay';
const validDisplay=(value:unknown):value is CompletionDisplay=>value==='hide'||value==='strike';
const outstanding=new Set<Promise<void>>();

function track(operation:Promise<void>):Promise<void>{
  outstanding.add(operation);
  void operation.then(()=>outstanding.delete(operation),()=>outstanding.delete(operation));
  return operation;
}

/** Wait through reads, queued writes and any rollback before approving app close. */
export async function flushCompletionDisplaySettings():Promise<void>{
  while(outstanding.size)await Promise.all([...outstanding]);
}

/** Device-local settings controller; exported so races can be verified without a DOM. */
export function createCompletionDisplayPreferences(call:SettingsBridge=bridge){
  let state:PreferenceState={completionDisplay:'hide',error:''};
  let committed:CompletionDisplay='hide',committedRevision=0,revision=0;
  let initialRead:Promise<void>|null=null,queue=Promise.resolve();
  const listeners=new Set<()=>void>();
  const publish=(next:PreferenceState)=>{state=next;for(const listener of listeners)listener();};
  const getSnapshot=()=>state;
  const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};

  const load=():Promise<void>=>{
    if(initialRead)return initialRead;
    const atStart=revision;
    initialRead=track(Promise.resolve().then(()=>call<string|null>('settings.get',{key:SETTING_KEY})).then(saved=>{
      const value=validDisplay(saved)?saved:'hide';
      if(committedRevision===0)committed=value;
      // A delayed read establishes the rollback value without replacing a newer choice.
      if(revision===atStart)publish({completionDisplay:value,error:''});
    }).catch(()=>{
      if(revision===atStart)publish({...state,error:tr("저장된 완료 표시 설정을 불러오지 못해 기본 설정을 사용합니다.")});
    }));
    queue=initialRead;
    return initialRead;
  };

  const setCompletionDisplay=(value:CompletionDisplay):Promise<void>=>{
    if(!validDisplay(value))return Promise.resolve();
    void load();
    const request=++revision;
    publish({completionDisplay:value,error:''});
    const operation=queue.then(async()=>{
      try{
        await call<void>('settings.set',{key:SETTING_KEY,value});
        committed=value;committedRevision=request;
      }catch(cause){
        if(revision===request){
          const message=cause instanceof Error?cause.message:String(cause);
          publish({completionDisplay:committed,error:tr("완료 표시 설정을 저장하지 못해 이전 설정으로 돌아갔습니다. {0}", message)});
        }
      }
    });
    queue=track(operation);
    return operation;
  };
  return {getSnapshot,subscribe,load,setCompletionDisplay};
}

/** These values use sync_state settings and never enter the task sync outbox. */
export function useCompletionDisplay():{
  completionDisplay:CompletionDisplay;setCompletionDisplay:(value:CompletionDisplay)=>Promise<void>;error:string;
}{
  const [preferences]=useState(()=>createCompletionDisplayPreferences());
  const state=useSyncExternalStore(preferences.subscribe,preferences.getSnapshot,preferences.getSnapshot);
  useEffect(()=>{void preferences.load();},[preferences]);
  return {...state,setCompletionDisplay:preferences.setCompletionDisplay};
}
