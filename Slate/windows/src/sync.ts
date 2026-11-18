import { assertLegacySyncSafe, legacySyncConflicts } from './syncLegacySafety';
import {keepBoth} from './syncKeepBoth';
import { bridge as nativeBridge } from './bridge';
import type { Category, Change, EntityName, Section, Task } from './types';
import {SyncV4,type SyncConflict} from './syncV4';
import {CalendarSharingClient,type CalendarSharingStatus} from './calendarSharing';

export type Bridge = <T>(method: string, args?: unknown) => Promise<T>;
export interface SyncConfiguration { url: string; publishableKey: string }
export interface SyncStatus {
  configured: boolean;
  authenticated: boolean;
  url: string;
  publishableKey: string;
  userId: string | null;
  email: string | null;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  busy: boolean;
  secureStorageBlocked?: boolean;
  conflictCount?: number;
  calendarSharingError?:string|null;
}
interface Session { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } }
interface Binding { url: string; userId: string }
interface Pending { id: number; entity: EntityName; entityId: string; payload: Category | Section | Task; legacyDdayMissing?: boolean; legacyScheduleTimeMissing?: boolean }
type Row = Record<string, unknown>;
const ENTITIES: EntityName[] = ['categories', 'sections', 'tasks'];
const COMMON = ['id', 'sortKey', 'createdAt', 'updatedAt', 'deletedAt'] as const;
const FIELDS: Record<EntityName, readonly string[]> = {
  categories: [...COMMON, 'name'],
  sections: [...COMMON, 'categoryId', 'name'],
  tasks: [...COMMON, 'categoryId', 'sectionId', 'title', 'notes', 'scheduledDate', 'scheduledStartMinute', 'scheduledEndMinute', 'deadlineDate', 'ddayEnabled', 'completedAt'],
};
const snake = (key: string) => key.replace(/[A-Z]/g, value => `_${value.toLowerCase()}`);
const message = (error: unknown) => error instanceof Error ? error.message : String(error);
const SECURE_STORAGE_LOCKED = '[SLATE_KEYCHAIN_LOCKED]';

/** Only known application fields cross the bridge/network boundary. */
export function toServerRow(entity: EntityName, value: Category | Section | Task, legacyDdayMissing = false, legacyScheduleTimeMissing = false): Row {
  const source = value as unknown as Row;
  return Object.fromEntries(FIELDS[entity].filter(key => !(key === 'ddayEnabled' && legacyDdayMissing)
    && !(legacyScheduleTimeMissing && (key === 'scheduledStartMinute' || key === 'scheduledEndMinute')))
    .map(key => [snake(key), key === 'ddayEnabled' ? source[key] ?? false : source[key] ?? null]));
}

function validateServerScheduleTime(row: Row, requireFields = false): void {
  const hasStart = Object.hasOwn(row, 'scheduled_start_minute'), hasEnd = Object.hasOwn(row, 'scheduled_end_minute');
  if (!hasStart && !hasEnd && !requireFields) return;
  if (!hasStart || !hasEnd) throw new Error('서버 시간표 필드가 없습니다. Supabase의 supabase/schema.sql을 업데이트하세요. 로컬 시간표를 유지합니다.');
  const start = row.scheduled_start_minute, end = row.scheduled_end_minute;
  if (start === null && end === null) return;
  if (typeof start !== 'number' || typeof end !== 'number' || !Number.isInteger(start) || !Number.isInteger(end)
    || start < 0 || start >= end || end > 1440 || typeof row.scheduled_date !== 'string' || !row.scheduled_date) {
    throw new Error('서버 시간표의 예정일과 시작·종료 시간이 올바르지 않습니다.');
  }
}

export function fromServerRow(entity: EntityName, row: Row): Change {
  if (typeof row.id !== 'string' || !row.id || typeof row.updated_at !== 'string') {
    throw new Error('서버에서 올바르지 않은 할 일 데이터를 받았습니다.');
  }
  if (entity === 'tasks') validateServerScheduleTime(row);
  const value = Object.fromEntries(FIELDS[entity].map(key => {
    const item = row[snake(key)] ?? null;
    if (key === 'ddayEnabled') {
      if (item !== null && typeof item !== 'boolean') throw new Error('서버 D-Day 사용 여부가 올바르지 않습니다.');
      return [key, item ?? false];
    }
    // PostgreSQL returns a UTC offset; normalize to the local ISO representation.
    if (key.endsWith('At') && typeof item === 'string') {
      const time = new Date(item);
      if (Number.isNaN(time.valueOf())) throw new Error('서버 날짜 형식이 올바르지 않습니다.');
      return [key, time.toISOString()];
    }
    return [key, item];
  }));
  return { entity, value: value as unknown as Category | Section | Task };
}

function validateConfiguration(input: SyncConfiguration): SyncConfiguration {
  const url = new URL(input.url.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new Error('Supabase 프로젝트의 HTTPS 기본 URL을 입력하세요.');
  }
  const key = input.publishableKey.trim();
  if (key.startsWith('sb_secret_')) throw new Error('Secret/service role 키는 사용할 수 없습니다. Publishable 키를 사용하세요.');
  if (!key.startsWith('sb_publishable_')) {
    try {
      const part = key.split('.')[1];
      const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role !== 'anon') throw new Error('not anon');
    } catch {
      throw new Error('Publishable 키 또는 기존 anon 공개 키만 사용할 수 있습니다.');
    }
  }
  return { url: url.origin, publishableKey: key };
}

/** Local-first sync. The host stores sync.session with Windows DPAPI, never localStorage.
 * All writes and auth changes are serialized; status reads remain available during sync.
 * Run syncOnce on app start, online, local edits (debounced), and every 30 seconds.
 */
export class SyncEngine {
  private config: SyncConfiguration | null = null;
  private session: Session | null = null;
  private binding: Binding | null = null;
  private installation = '';
  private initialized: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private inFlightSync: Promise<SyncStatus> | null = null;
  private busy = false;
  private lastSyncedAt: string | null = null;
  private lastError: string | null = null;
  private secureStorageBlocked = false;
  private secureStorageFailure: Error | null = null;
  private inFlightSecureRetry: Promise<SyncStatus> | null = null;
  private v4Instance?:SyncV4;
  private get v4(){return this.v4Instance??=new SyncV4(this.call,(path,body)=>this.authenticated(path,{method:'POST',body:JSON.stringify(body)}));}
  private calendarSharingError:string|null=null;

  constructor(private call: Bridge = nativeBridge, private fetcher: typeof fetch = globalThis.fetch.bind(globalThis)) {}
  async getConflicts(){await this.init();const host=await this.call<{syncProtocol?:number}>('metadata');return host.syncProtocol===4?this.v4.conflicts():[];}
  async resolveConflict(conflict:SyncConflict,choice:'local'|'remote'){
    await this.serialized(()=>this.v4.resolve(conflict,choice));
    return this.getStatus();
  }

  private rememberFailure(error: unknown): void {
    const detail = message(error);
    if (detail.startsWith(SECURE_STORAGE_LOCKED)) {
      this.secureStorageBlocked = true;
      this.secureStorageFailure = new Error(detail);
      this.lastError = detail.slice(SECURE_STORAGE_LOCKED.length).trim() || '저장된 로그인 정보에 접근할 수 없어 동기화를 일시 중지했습니다.';
    } else if (!this.secureStorageBlocked) this.lastError = detail;
  }
  private requireSecureStorage(): void {
    if (this.secureStorageBlocked) throw this.secureStorageFailure!;
  }
  private async get(key: string): Promise<string | null> {
    this.requireSecureStorage();
    try { return await this.call<string | null>('settings.get', { key }); }
    catch (error) { this.rememberFailure(error); throw error; }
  }
  private async set(key: string, value: unknown): Promise<void> {
    this.requireSecureStorage();
    try { await this.call<void>('settings.set', { key, value: value === null ? null : JSON.stringify(value) }); }
    catch (error) { this.rememberFailure(error); throw error; }
  }
  private init(): Promise<void> {
    if (this.secureStorageBlocked) return Promise.reject(this.secureStorageFailure!);
    if (!this.initialized) this.initialized = (async () => {
      // Stop at the first denial. In particular, an unreadable ownership binding
      // must never be mistaken for a new, unbound database.
      const config = await this.get('sync.config');
      const binding = await this.get('sync.binding');
      const installation = await this.get('sync.installation');
      const last = await this.get('sync.lastSyncedAt');
      const session = await this.get('sync.session');
      this.config = config ? validateConfiguration(JSON.parse(config)) : null;
      this.session = session ? JSON.parse(session) : null;
      this.binding = binding ? JSON.parse(binding) : null;
      this.installation = installation ? JSON.parse(installation) : crypto.randomUUID();
      this.lastSyncedAt = last ? JSON.parse(last) : null;
      if (!installation) await this.set('sync.installation', this.installation);
      if (this.session && (!this.config || !this.binding || this.binding.url !== this.config.url || this.binding.userId !== this.session.user.id)) {
        this.session = null;
        await this.set('sync.session', null);
        this.lastError = '저장된 계정 연결이 일치하지 않습니다. 기존 계정으로 다시 로그인하세요.';
      }
    })().catch(error => { this.initialized = null; this.rememberFailure(error); throw error; });
    return this.initialized;
  }

  private serialized<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.queue.then(async () => {
      try {
        await this.init();
        this.requireSecureStorage();
        this.busy = true;
        this.lastError = null;
        return await operation();
      }
      catch (error) { this.rememberFailure(error); throw error; }
      finally { this.busy = false; }
    });
    this.queue = next.catch(() => undefined);
    return next;
  }

  async getStatus(): Promise<SyncStatus> {
    try { await this.init(); }
    catch (error) { if (!this.secureStorageBlocked) throw error; }
    const metadata = await this.call<{ pendingCount: number;syncProtocol?:number }>('metadata');
    return {
      configured: !!this.config, authenticated: !!this.session && !this.secureStorageBlocked,
      url: this.config?.url ?? '', publishableKey: this.config?.publishableKey ?? '',
      userId: this.session?.user.id ?? null, email: this.session?.user.email ?? null,
      pendingCount: metadata.pendingCount, lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastError, busy: this.busy, secureStorageBlocked: this.secureStorageBlocked,
      conflictCount:metadata.syncProtocol===4?(await this.v4.conflicts()).length:0,
      calendarSharingError:this.calendarSharingError,
    };
  }

  /** A settings-button action only. The host retries without displaying system UI. */
  retrySecureAccess(): Promise<SyncStatus> {
    if (this.inFlightSecureRetry) return this.inFlightSecureRetry;
    if (!this.secureStorageBlocked) return this.getStatus();
    const work = this.queue.then(async () => {
      await this.call('settings.retrySecureAccess');
      this.secureStorageBlocked = false;
      this.secureStorageFailure = null;
      this.initialized = null;
      this.lastError = null;
      return this.getStatus();
    });
    this.queue = work.catch(() => undefined);
    this.inFlightSecureRetry = work.finally(() => { this.inFlightSecureRetry = null; });
    return this.inFlightSecureRetry;
  }

  async configure(input: SyncConfiguration): Promise<SyncStatus> {
    await this.serialized(async () => {
      const config = validateConfiguration(input);
      if (this.binding && this.binding.url !== config.url) {
        throw new Error('이 데이터베이스는 기존 Supabase 프로젝트에 연결되어 있습니다. 다른 프로젝트로 자동 전송할 수 없습니다.');
      }
      await this.set('sync.config', config);
      this.config = config;
    });
    return this.getStatus();
  }

  private async request(path: string, init: RequestInit = {}, token?: string): Promise<unknown> {
    this.requireSecureStorage();
    if (!this.config) throw new Error('먼저 Supabase URL과 Publishable 키를 설정하세요.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await this.fetcher(`${this.config.url}${path}`, {
        ...init, signal: controller.signal, cache: 'no-store', redirect: 'error',
        headers: { apikey: this.config.publishableKey, 'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
      });
      const body = await response.text();
      let parsed: unknown = null;
      try { parsed = body ? JSON.parse(body) : null; } catch { /* Report status without exposing arbitrary HTML. */ }
      if (!response.ok) {
        const failure = parsed as { msg?: string; message?: string; error_description?: string; error?: string } | null;
        throw new Error(`Supabase ${response.status}: ${failure?.msg || failure?.message || failure?.error_description || failure?.error || '요청에 실패했습니다.'}`);
      }
      return parsed;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw new Error('동기화 응답 시간이 초과되었습니다. 저장된 변경사항은 다음 연결 때 재시도합니다.');
      throw error;
    } finally { clearTimeout(timeout); }
  }

  private async acceptSession(value: unknown): Promise<void> {
    const received = value as Session & { expires_in?: number };
    if (!received?.access_token || !received.refresh_token || !received.user?.id || !this.config) throw new Error('로그인 응답이 올바르지 않습니다.');
    if (this.binding && (this.binding.url !== this.config.url || this.binding.userId !== received.user.id)) {
      throw new Error('이 PC의 데이터는 다른 계정에 연결되어 있습니다. 기존 계정으로 로그인하세요. 데이터는 전송되지 않았습니다.');
    }
    const binding: Binding = { url: this.config.url, userId: received.user.id };
    const session: Session = {
      access_token: received.access_token, refresh_token: received.refresh_token,
      expires_at: received.expires_at || Math.floor(Date.now() / 1000) + (received.expires_in || 3600),
      user: { id: received.user.id, email: received.user.email },
    };
    // Persist the account binding before a session can transmit local data.
    await this.set('sync.binding', binding);
    this.binding = binding;
    await this.set('sync.session', session);
    this.session = session;
  }

  async signIn(email: string, password: string): Promise<SyncStatus> {
    await this.serialized(async () => {
      await this.acceptSession(await this.request('/auth/v1/token?grant_type=password', {
        method: 'POST', body: JSON.stringify({ email: email.trim(), password }),
      }));
    });
    return this.getStatus();
  }

  async signUp(email: string, password: string): Promise<{ needsEmailConfirmation: boolean; status: SyncStatus }> {
    let needsEmailConfirmation = false;
    await this.serialized(async () => {
      const result = await this.request('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: email.trim(), password }) });
      if ((result as Partial<Session>)?.access_token) await this.acceptSession(result);
      else needsEmailConfirmation = true;
    });
    return { needsEmailConfirmation, status: await this.getStatus() };
  }

  async signOut(): Promise<SyncStatus> {
    await this.serialized(async () => {
      const token = this.session?.access_token;
      await this.set('sync.session', null);
      this.session = null;
      if (token) {
        try { await this.request('/auth/v1/logout?scope=local', { method: 'POST' }, token); }
        catch { this.lastError = '이 PC에서는 로그아웃했습니다. 오프라인 상태에서는 서버 세션 해제가 지연될 수 있습니다.'; }
      }
      // Account binding, local data and outbox deliberately survive sign-out.
    });
    return this.getStatus();
  }

  private calendarClient():CalendarSharingClient {
    if(!this.config||!this.session||!this.binding||this.binding.url!==this.config.url||this.binding.userId!==this.session.user.id)throw new Error('캘린더 공유를 사용하려면 같은 Slate 계정으로 로그인해 주세요.');
    return new CalendarSharingClient(this.call,(path,init)=>this.authenticated(path,init),this.binding,()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('slate-calendar-sharing-applied'));});
  }
  private calendarOperation<T>(operation:()=>Promise<T>):Promise<T> {
    const next=this.queue.then(async()=>{try{await this.init();this.requireSecureStorage();this.busy=true;const value=await operation();this.calendarSharingError=null;return value;}catch(error){this.calendarSharingError=message(error);throw error;}finally{this.busy=false;}});
    this.queue=next.catch(()=>undefined);return next;
  }
  async getCalendarSharingStatus():Promise<CalendarSharingStatus> {
    await this.init();const host=await this.call<{calendarSharing?:number}>('metadata');
    if(host.calendarSharing!==1)return {supported:false,enabled:false};
    const status=await this.call<CalendarSharingStatus>('google.sharing.status');return {...status,lastError:this.calendarSharingError??undefined};
  }
  async enableCalendarSharing(code?:string):Promise<CalendarSharingStatus> {
    await this.calendarOperation(()=>this.calendarClient().pair(code));return this.getCalendarSharingStatus();
  }
  async syncCalendarSharing():Promise<CalendarSharingStatus> {
    await this.calendarOperation(()=>this.calendarClient().sync());return this.getCalendarSharingStatus();
  }
  async pauseCalendarSharing():Promise<CalendarSharingStatus> {
    await this.calendarOperation(async()=>{this.calendarClient();await this.call('google.sharing.pause',{binding:this.binding});});return this.getCalendarSharingStatus();
  }
  async calendarSharingCode():Promise<string> {
    await this.init();this.calendarClient();return this.call<string>('google.sharing.code',{binding:this.binding});
  }

  private async accessToken(force = false): Promise<string> {
    if (!this.session) throw new Error('동기화하려면 로그인하세요.');
    if (force || this.session.expires_at < Math.floor(Date.now() / 1000) + 60) {
      await this.acceptSession(await this.request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', body: JSON.stringify({ refresh_token: this.session.refresh_token }),
      }));
    }
    return this.session!.access_token;
  }

  private async authenticated(path: string, init: RequestInit = {}): Promise<unknown> {
    try { return await this.request(path, init, await this.accessToken()); }
    catch (error) {
      if (!message(error).startsWith('Supabase 401:')) throw error;
      return this.request(path, init, await this.accessToken(true));
    }
  }

  syncOnce(): Promise<SyncStatus> {
    if (this.inFlightSync) return this.inFlightSync;
    if (this.secureStorageBlocked) return this.getStatus();
    this.inFlightSync = this.serialized(async () => {
      if (!this.config || !this.session) return;
      if (!this.binding || this.binding.url !== this.config.url || this.binding.userId !== this.session.user.id) throw new Error('동기화 계정 연결이 일치하지 않습니다.');
      const host = await this.call<{syncProtocol?:number;keepBoth?:number;calendarSharing?:number}>('metadata');
      try {
      // Old RPCs silently ignore unknown JSON fields. Schema 3 deploys the time
      // columns and preserving RPC atomically, before any edits can be pushed.
      let serverVersion=0;
      try {
        const version = await this.authenticated('/rest/v1/rpc/slate_schema_version');
        if (typeof version !== 'number' || version < 3) throw new Error('Slate schema version is older than 3');
        serverVersion=version;
      } catch (error) {
        if (/slate_schema_version|Slate schema version|PGRST202|Supabase 404/i.test(message(error))) throw new Error('시간표 동기화에는 Supabase 스키마 업데이트가 필요합니다. supabase/schema.sql을 SQL Editor에서 다시 실행하세요. 로컬 변경사항은 보관됩니다.');
        throw error;
      }
      if(host.syncProtocol===4){
        if(serverVersion<4)throw new Error('안전한 동기화를 위한 서버 업데이트가 필요합니다. 로컬 변경사항은 보관됩니다.');
        await this.v4.run(this.installation,this.session.user.id,host.keepBoth===1);
        const completedAt=new Date().toISOString();await this.set('sync.lastSyncedAt',completedAt);this.lastSyncedAt=completedAt;
        return;
      }
      let pending = await this.call<Pending[]>('sync.pending');
      // Coalesce old edits while acknowledging only the exact captured outbox IDs.
      // New UI edits created during this sync stay pending, and merge must preserve them.
      const groups = new Map<string, { latest: Pending; ids: number[] }>();
      const groupPending = () => { groups.clear(); for (const item of pending) {
        if (!ENTITIES.includes(item.entity) || item.entityId !== item.payload.id || !Number.isSafeInteger(item.id)) throw new Error('로컬 동기화 대기열이 올바르지 않습니다.');
        const key = `${item.entity}:${item.entityId}`;
        const group = groups.get(key) ?? { latest: item, ids: [] };
        group.ids.push(item.id);
        if (item.id > group.latest.id) group.latest = item;
        groups.set(key, group);
      }};
      groupPending();
      // V3 has no atomic baseline comparison. Read before writing so recovery
      // cannot silently replay days of offline edits over another device.
      if (groups.size) {
        const remote = new Map<string, Row>();
        for (const entity of ENTITIES) {
          let after: string | null = null;
          for (let page = 0; ; page++) {
            if (page >= 10000) throw new Error('동기화 사전 조회 한도를 초과해 대기열을 보존했습니다.');
            const params = new URLSearchParams({ select: '*', owner_id: 'eq.' + this.session.user.id, order: 'id.asc', limit: '500' });
            if (after !== null) params.set('id', 'gt.' + after);
            const batch = await this.authenticated('/rest/v1/' + entity + '?' + params);
            if (!Array.isArray(batch)) throw new Error('동기화 사전 조회 응답이 올바르지 않습니다.');
            if (!batch.length) break;
            for (const row of batch as Row[]) {
              if (row.owner_id !== this.session.user.id || typeof row.id !== 'string' || !row.id || (after !== null && row.id <= after)) throw new Error('동기화 사전 조회의 계정·순서가 일치하지 않습니다.');
              if(entity==='tasks'){
                if(typeof row.dday_enabled!=='boolean')throw new Error('서버 D-Day 필드가 없어 모든 로컬 변경사항을 보관했습니다.');
                validateServerScheduleTime(row,true);
              }
              fromServerRow(entity, row);
              remote.set(entity + ':' + row.id, row);
              after = row.id;
            }
          }
        }
        const collisions = legacySyncConflicts([...groups.values()].map(group => group.latest), remote, this.lastSyncedAt);
        if (collisions.length && host.keepBoth === 1) {
          await keepBoth(this.call, collisions.map(item=>({entity:item.entity,ids:groups.get(`${item.entity}:${item.entityId}`)!.ids,local:item.payload,remote:fromServerRow(item.entity,remote.get(`${item.entity}:${item.entityId}`)!).value})),
            [...remote.entries()].filter(([key])=>!key.startsWith('tasks:')).map(([key,row])=>fromServerRow(key.split(':')[0] as EntityName,row)));
          pending = await this.call<Pending[]>('sync.pending');
          groupPending();
        }
        assertLegacySyncSafe([...groups.values()].map(group => group.latest), remote, this.lastSyncedAt);
      }
      for (const entity of ENTITIES) {
        for (const { latest, ids } of groups.values()) {
          if (latest.entity !== entity) continue;
          const receipt = await this.authenticated('/rest/v1/rpc/slate_apply_change', {
            method: 'POST', body: JSON.stringify({
              p_entity: entity, p_mutation_id: `${this.installation}:${latest.id}`,
              p_value: toServerRow(entity, latest.payload, latest.legacyDdayMissing, latest.legacyScheduleTimeMissing),
            }),
          }) as { applied?: boolean; duplicate?: boolean; row?: Row } | null;
          if (receipt?.applied !== true && receipt?.duplicate !== true) throw new Error('서버에서 변경사항 저장 확인을 받지 못했습니다. 대기열을 유지합니다.');
          if (entity === 'tasks' && receipt.applied === true && typeof receipt.row?.dday_enabled !== 'boolean') {
            throw new Error('Supabase D-Day 저장 함수가 업데이트되지 않았습니다. supabase/schema.sql을 다시 실행하세요. 대기열을 유지합니다.');
          }
          if (entity === 'tasks' && receipt.applied === true) {
            validateServerScheduleTime(receipt.row!, true);
            if (!latest.legacyScheduleTimeMissing) {
              const sent = latest.payload as Task;
              if (receipt.row!.scheduled_start_minute !== (sent.scheduledStartMinute ?? null)
                || receipt.row!.scheduled_end_minute !== (sent.scheduledEndMinute ?? null)) throw new Error('서버 시간표 저장값이 요청과 달라 대기열을 유지합니다. Supabase 저장 함수를 확인하세요.');
            }
          }
          await this.call('sync.ack', { ids });
        }
      }
      // Fetch complete state by immutable ID. No timestamp watermark can skip a late
      // transaction or ties; concurrent inserts behind the cursor arrive next poll.
      // Tombstones are included. A page is merged atomically by the SQLite host.
      for (const entity of ENTITIES) {
        let after: string | null = null;
        while (true) {
          const params = new URLSearchParams({ select: '*', owner_id: `eq.${this.session.user.id}`, order: 'id.asc', limit: '500' });
          if (after !== null) params.set('id', `gt.${after}`);
          const result = await this.authenticated(`/rest/v1/${entity}?${params}`);
          if (!Array.isArray(result)) throw new Error('서버 동기화 응답이 배열이 아닙니다. 스키마 설정을 확인하세요.');
          if (!result.length) break;
          const rows = result as Row[];
          if (rows.some(row => row.owner_id !== this.session!.user.id)) throw new Error('다른 계정의 서버 데이터가 반환되어 동기화를 중지했습니다. RLS를 확인하세요.');
          if (entity === 'tasks' && rows.some(row => typeof row.dday_enabled !== 'boolean')) throw new Error('서버 D-Day 필드가 없습니다. Supabase의 supabase/schema.sql을 업데이트하세요. 로컬 D-Day 설정을 유지합니다.');
          if (entity === 'tasks') rows.forEach(row => validateServerScheduleTime(row, true));
          const lastId = rows.at(-1)!.id;
          if (typeof lastId !== 'string' || lastId === after) throw new Error('서버 페이지 순서가 올바르지 않습니다.');
          await this.call('sync.merge', { changes: rows.map(row => fromServerRow(entity, row)) });
          after = lastId;
          // Do not assume a short page means EOF: Supabase can impose a smaller cap.
        }
      }
      const completedAt = new Date().toISOString();
      await this.set('sync.lastSyncedAt', completedAt);
      this.lastSyncedAt = completedAt;
      } finally {
      if(host.calendarSharing===1){
        try{const sharing=await this.call<CalendarSharingStatus>('google.sharing.status');if(sharing.enabled)await this.calendarClient().sync();this.calendarSharingError=null;}
        catch(error){this.calendarSharingError=message(error);}
      }
      }
    }).then(() => this.getStatus()).catch(error => {
      if (this.secureStorageBlocked) return this.getStatus();
      throw error;
    }).finally(() => { this.inFlightSync = null; });
    return this.inFlightSync;
  }
}

export const createSyncEngine = (call?: Bridge, fetcher?: typeof fetch) => new SyncEngine(call, fetcher);
export const syncEngine = createSyncEngine();
