import type {Task} from './types';
export const detailMinute=(value:number|null|undefined)=>value==null?'':`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
export function detailTimePatch(task:Task,start:string,end:string):{patch:Partial<Task>|null;error:string}{
 const a=start.trim(),b=end.trim();
 if(!a&&!b)return {patch:task.scheduledStartMinute==null&&task.scheduledEndMinute==null?null:{scheduledStartMinute:null,scheduledEndMinute:null},error:''};
 if(!task.scheduledDate)return {patch:null,error:'먼저 예정일을 지정해 주세요.'};
 const parse=(text:string)=>{if(!/^\d{2}:\d{2}$/.test(text))return null;const [h,m]=text.split(':').map(Number);return h<24&&m<60?h*60+m:h===24&&m===0?1440:null;},from=parse(a),to=parse(b);
 if(from==null||to==null||from>=1440||to<=from)return {patch:null,error:'시작·종료 시간을 HH:mm으로 입력하고 종료를 더 늦게 지정해 주세요.'};
 return {patch:from===task.scheduledStartMinute&&to===task.scheduledEndMinute?null:{scheduledStartMinute:from,scheduledEndMinute:to},error:''};
}
