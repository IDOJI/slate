import type {Change, EntityName, Category, Section, Task} from './types';
import type {Bridge} from './sync';

export type PreservedConflict = {entity:EntityName; ids:number[]; local:Category|Section|Task; remote:Category|Section|Task};

/** The host archives both complete rows, creates local copies and retires only
 * the exact previewed outbox entries in one transaction. No field merge. */
export async function keepBoth(call:Bridge, conflicts:PreservedConflict[], parents:Change[] = [], deferRemote = false) {
  if (!conflicts.length) return;
  await call('sync.keepBoth', {conflicts:conflicts.map(item=>({...item,copyId:`conflict_${crypto.randomUUID().replaceAll('-','')}`})), parents, deferRemote});
}
