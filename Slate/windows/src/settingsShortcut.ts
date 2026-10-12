export function isSettingsShortcut(event: Pick<KeyboardEvent, 'key'|'code'|'metaKey'|'ctrlKey'|'altKey'|'shiftKey'|'isComposing'>): boolean {
  return !event.isComposing && !event.altKey && !event.shiftKey
    && (event.metaKey || event.ctrlKey) && (event.key === ',' || event.code === 'Comma');
}
