import type {Snapshot} from './types';

// Older clients used this ID format when they promoted archived versions to
// ordinary tasks. Titles are editable and cannot identify those rows.
export function isSyncConflictCopy(id:string):boolean {
  return /^conflict_[0-9a-f]{32}$/i.test(id);
}

export function hideSyncConflictCopies(snapshot:Snapshot):Snapshot {
  return {...snapshot,tasks:snapshot.tasks.filter(task=>!isSyncConflictCopy(task.id))};
}
