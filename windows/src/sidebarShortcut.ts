export function isProjectSidebarShortcut(event:Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'metaKey'|'altKey'|'shiftKey'|'isComposing'|'keyCode'>):boolean{
 return !event.isComposing&&event.keyCode!==229&&!event.altKey&&!event.shiftKey&&(event.ctrlKey||event.metaKey)&&(event.code==='Slash'||event.key==='/');
}
