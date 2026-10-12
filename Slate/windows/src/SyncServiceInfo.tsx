import React from 'react';
import {t as tr} from './i18n';
import type {SyncStatus} from './sync';
import type {GoogleStatus} from './googleCalendar';
import {syncServerOrigin} from './syncEndpointLabel';
import './sync-service-info.css';
import {SyncConflicts} from './SyncConflicts';

export function SyncServiceInfo({status,calendarStatus,onResolved}:{status:SyncStatus|null;calendarStatus:GoogleStatus|null;onResolved?:()=>Promise<void>}) {
  const origin=syncServerOrigin(status?.url??'');
  const syncState=!status?tr('확인 중…'):status.secureStorageBlocked?tr('동기화 일시 중지'):status.authenticated?tr('연결됨'):tr('연결 안 됨');
  const calendarState=!calendarStatus?tr('확인 중…'):calendarStatus.connecting?tr('연결 중…'):calendarStatus.connected?(calendarStatus.mode==='oauth'?tr('양방향'):tr('읽기 전용')):tr('연결 안 됨');
  return <section className="sync-service-info" aria-label={tr('외부 서비스')}>
    <h3>{tr('외부 서비스')}</h3>
    <div className="sync-service-card">
      <div className="sync-service-heading"><strong>Supabase</strong><span>{syncState}</span></div>
      <p>{tr('할일·기기 간 동기화')}</p>
      <dl><dt>{tr('서버 주소')}</dt><dd>{origin??(status?.configured?tr('주소 확인 불가'):tr('연결 안 됨'))}</dd></dl>
    </div>
    <div className="sync-service-card">
      <div className="sync-service-heading"><strong>Google Calendar</strong><span>{calendarState}</span></div>
      <p>{tr('캘린더 연동 · 기기 간 할일 동기화와 별도')}</p>
      <small>{tr('연결 관리는 캘린더 탭에서 할 수 있습니다.')}</small>
    </div>
    <SyncConflicts onResolved={onResolved}/>
  </section>;
}
