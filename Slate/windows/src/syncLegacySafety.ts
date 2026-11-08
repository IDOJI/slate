import type { Category, Section, Task, EntityName } from './types';
type Pending = { entity: EntityName; entityId: string; payload: Category | Section | Task; legacyDdayMissing?: boolean; legacyScheduleTimeMissing?: boolean };
type Row = Record<string, unknown>;
const snake = (key: string) => key.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
const normalize = (key: string, value: unknown): unknown => key.endsWith('_at') && typeof value === 'string' ? new Date(value).toISOString() : value ?? null;

/** V3 cannot compare an edit baseline atomically. Fail closed before any batch
 * writes when a remote row changed after the last successful full pull.
 * This is a recovery guard, not a substitute for the staged V4 server protocol.
 */
export function legacySyncConflicts<T extends Pending>(pending: T[], remote: Map<string, Row>, lastSyncedAt: string | null): T[] {
  const watermark = lastSyncedAt === null ? -Infinity : Date.parse(lastSyncedAt);
  if (Number.isNaN(watermark)) throw new Error('마지막 동기화 시각을 확인할 수 없어 대기열을 보존했습니다.');
  const conflicts: T[] = [];
  for (const item of pending) {
    const row = remote.get(item.entity + ':' + item.entityId);
    if (!row) continue;
    const updated = typeof row.updated_at === 'string' ? Date.parse(row.updated_at) : NaN;
    if (!Number.isFinite(updated)) throw new Error('서버 수정 시각이 올바르지 않아 대기열을 보존했습니다.');
    if (updated <= watermark) continue;
    const fields = Object.entries(item.payload).filter(([key]) => !['createdAt', 'updatedAt'].includes(key)
      && !(item.legacyDdayMissing && key === 'ddayEnabled')
      && !(item.legacyScheduleTimeMissing && ['scheduledStartMinute', 'scheduledEndMinute'].includes(key)));
    if (fields.some(([key, value]) => JSON.stringify(normalize(snake(key), value)) !== JSON.stringify(normalize(snake(key), row[snake(key)])))) conflicts.push(item);
  }
  return conflicts;
}

export function assertLegacySyncSafe(pending: Pending[], remote: Map<string, Row>, lastSyncedAt: string | null): void {
  const conflicts = legacySyncConflicts(pending, remote, lastSyncedAt);
  if (conflicts.length) throw new Error('Mac과 서버 양쪽에서 변경된 항목 ' + conflicts.length + '개가 있습니다. 덮어쓰기를 중지하고 모든 로컬 변경을 보존했습니다. 충돌 해결이 필요합니다.');
}
