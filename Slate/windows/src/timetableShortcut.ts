export function isTodayTimeTableShortcut(event:Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'isComposing'>):boolean{
 return !event.isComposing&&!event.altKey&&event.shiftKey&&(event.ctrlKey||event.metaKey)&&(event.code==='KeyT'||event.key.toLowerCase()==='t');
}
