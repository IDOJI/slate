import {useEffect,useState} from 'react';
import {bridge} from './bridge';
import {t as tr,localeTag} from './i18n';
import {V2Dialog} from './V2Dialog';
type Entry={id:string;label:string;createdAt:string;state:'applied'|'undone';canUndo:boolean;canRedo:boolean;blockedReason?:string};
export function OperationHistory({onClose,onAction}:{onClose:()=>void;onAction:(direction:'undo'|'redo',id?:string)=>Promise<void>}){
 const [rows,setRows]=useState<Entry[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=async()=>{try{const result=await bridge<{operations:Entry[]}>('operations.list');setRows(result.operations);setError('');}catch(e){setError(String(e));}finally{setLoading(false);}};
 useEffect(()=>{void load();},[]);
 async function run(direction:'undo'|'redo',id:string){if(busy)return;setBusy(true);setError('');try{await onAction(direction,id);await load();}catch(e){setError(String(e));}finally{setBusy(false);}}
 return <V2Dialog title={tr('변경 기록')} onClose={onClose} busy={busy} className="operation-history">{loading?<p role="status">{tr('기록을 불러오는 중…')}</p>:!rows.length?<p>{tr('아직 변경 기록이 없습니다.')}</p>:<ol>{rows.map(row=><li key={row.id}><div><strong>{tr(row.label)}</strong><small>{new Date(row.createdAt).toLocaleString(localeTag())} · {tr(row.state==='undone'?'실행 취소됨':'적용됨')}</small>{row.blockedReason&&<p className="inline-error">{tr(row.blockedReason)}</p>}</div><button type="button" className="secondary" disabled={busy||!(row.state==='undone'?row.canRedo:row.canUndo)} onClick={()=>void run(row.state==='undone'?'redo':'undo',row.id)}>{tr(row.state==='undone'?'재실행':'실행 취소')}</button></li>)}</ol>}{error&&<p role="alert" className="inline-error">{tr(error)}</p>}</V2Dialog>;
}
