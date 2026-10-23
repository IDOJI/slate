import {t as tr} from './i18n';
import type {ComponentType} from 'react';

export type HistoryView='completed'|'trash'|'recovery';
type Props={counts:Record<HistoryView,number>;disabled:boolean;onOpen:(view:HistoryView)=>void;onActivity?:()=>void;Icon:ComponentType<{name:string;size?:number}>};
export function SettingsHistory({counts,disabled,onOpen,onActivity,Icon}:Props){
 const items=[{id:'completed',title:'완료한 일',description:'완료된 할 일을 모아 봅니다.',icon:'completed'},{id:'trash',title:'휴지통',description:'보관한 할 일을 확인하고 복원합니다.',icon:'trash'},{id:'recovery',title:'복구함',description:'완료·삭제·D-Day 변경 기록에서 항목을 복원합니다.',icon:'upcoming'}] as const;
 return <section className="settings-history" aria-label={tr('기록')}><p>{tr('지난 할 일과 복원 기록을 한곳에서 확인하세요.')}</p><div>{items.map(item=><button key={item.id} type="button" data-history-view={item.id} disabled={disabled} onClick={()=>onOpen(item.id)}><span className="history-entry-icon"><Icon name={item.icon} size={20}/></span><span className="history-entry-copy"><strong>{tr(item.title)}</strong><small>{tr(item.description)}</small></span><span className="history-entry-count">{counts[item.id]}</span><span className="history-entry-arrow" aria-hidden="true">›</span></button>)}{onActivity&&<button type="button" data-history-view="activity" disabled={disabled} onClick={onActivity}><span className="history-entry-icon"><Icon name="notes" size={20}/></span><span className="history-entry-copy"><strong>{tr('활동 기록')}</strong><small>{tr('영역별 변경·완료 순서를 확인하고 텍스트로 저장합니다.')}</small></span><span className="history-entry-arrow" aria-hidden="true">›</span></button>}</div>{disabled&&<p className="history-entry-hint">{tr('작성 중인 할 일을 저장하거나 취소한 뒤 이동할 수 있습니다.')}</p>}</section>;
}
