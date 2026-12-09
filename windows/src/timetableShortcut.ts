export function isTodayTimeTableShortcut(event:Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'isComposing'>):boolean{
 return !event.isComposing&&!event.altKey&&event.shiftKey&&(event.ctrlKey||event.metaKey)&&(event.code==='KeyT'||event.key.toLowerCase()==='t');
}

export function isTimeTableTaskPanelShortcut(event:Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'isComposing'|'keyCode'>,macHost=false):boolean{
 const modifier=event.altKey&&!event.metaKey||macHost&&event.metaKey&&!event.altKey;
 return !event.isComposing&&event.keyCode!==229&&modifier&&!event.ctrlKey&&!event.shiftKey&&(event.code==='BracketLeft'||event.key==='[');
}

export function isTimeTableTaskFilterShortcut(event:Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'isComposing'|'keyCode'>):boolean{
 return !event.isComposing&&event.keyCode!==229&&event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey&&(event.code==='Tab'||event.key==='Tab');
}

/** Carry previously placed tasks to today, using the physical B key across layouts. */
export function isTimeTableCarryShortcut(event:Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'isComposing'|'keyCode'>):boolean{
 return !event.isComposing&&event.keyCode!==229&&!event.altKey&&event.shiftKey&&(event.ctrlKey||event.metaKey)&&(event.code==='KeyB'||event.key.toLowerCase()==='b');
}
