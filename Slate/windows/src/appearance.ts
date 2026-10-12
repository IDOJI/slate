export type Appearance = 'classic' | 'theme';
const KEY = 'slate.appearance.v1';
export function loadAppearance(storage: Pick<Storage,'getItem'> | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): Appearance {
  try { return storage?.getItem(KEY) === 'theme' ? 'theme' : 'classic'; } catch { return 'classic'; }
}
export function saveAppearance(value: Appearance, storage: Pick<Storage,'setItem'> | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): void {
  if (value !== 'classic' && value !== 'theme') throw new Error('올바르지 않은 화면 스타일입니다.');
  storage?.setItem(KEY, value);
}
