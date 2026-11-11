import {taskTags} from './taskTagModel';
import {t as tr,localeTag} from './i18n';
import {formatCalendarDate,formatCalendarWeekday} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import './calendar-date-settings.css';
import {useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent} from 'react';
import {CurrentTimeLine,useCurrentTimeColors} from './CurrentTimeLine';
import {addDays, dateKey} from './domain';
import {earliestTaskDate,taskListDate} from './taskDates';
import type {Category,CompletionDisplay,Section,Task} from './types';
import {DAY_MINUTES, MINUTE_HEIGHT, SLOT_MINUTES, createTimeRange, minuteLabel, moveTimeRange, positionOverlaps, resizeTimeRange, tasksForTimeTable, tasksForUnplacedDay, tasksForCarryOver, tasksForCarryOverPlacement, validTimeRange} from './timetable';
import './timetable.css';
import {GoogleEventEditor} from './GoogleEventEditor';
import {DEFAULT_LANE_SPLIT,MIN_LANE_SPLIT,MAX_LANE_SPLIT,clampLaneSplit,laneBounds,laneContains,laneSplitAt,readLaneSplit,saveLaneSplit} from './timetableLayout';
import {timetableCategoryColors,timetableCategoryColor,timetableTone,type TimetableTone} from './timetableColors';
import {isTimeTableTaskPanelShortcut,isTimeTableTaskFilterShortcut,isTimeTableCarryShortcut} from './timetableShortcut';
import {scopedTimetableTasks,type TimetableScope} from './timetableScope';

export type TimeTableExternalEvent = {id: string; title: string; startMinute: number; endMinute: number; allDay?: boolean;editable?:boolean;timeEditable?:boolean;notes?:string;recurring?:boolean};
export type ExternalEdit={title?:string;notes?:string;startMinute?:number;endMinute?:number};
export interface TimeTableProps {
  tasks: Task[]; date: string; completionDisplay?: CompletionDisplay; selectedId?: string | null;
  categories:Category[];sections:Section[];
  scope:TimetableScope;onScopeChange:(scope:TimetableScope)=>string;
  revealTask?:{id:string;date:string}|null;onRevealHandled:()=>void;
  nowRequest?:boolean; onNowRequestHandled?:()=>void;
  onDateChange: (date: string) => void;
  onCreate: (start: number, end: number) => void;
  onReschedule: (id: string, start: number, end: number) => void | Promise<void>;
  onUnplace: (id: string) => void | Promise<void>;
  onCarryOver: (ids:string[],scope:TimetableScope) => Promise<{date:string;count:number}>;
  onSelect: (id: string) => void; onOpenTask: (id: string) => void;
  externalEvents?: TimeTableExternalEvent[];
  onImportExternal?: (event: TimeTableExternalEvent) => void | Promise<void>;
  onSendExternal?: (task: Task) => void | Promise<void>;
  onDeleteExternal?: (event:TimeTableExternalEvent)=>Promise<void>;
  onUpdateExternal?: (event:TimeTableExternalEvent,changes:ExternalEdit)=>Promise<void>;
  externalBusy?:boolean;
  googleToolbar?: React.ReactNode;
}
type GesturePointer=Pick<globalThis.PointerEvent,'pointerId'|'clientX'|'clientY'|'preventDefault'|'stopPropagation'>;
type TaskDrag={id:string;external?:TimeTableExternalEvent;pointerId:number;element:HTMLElement;originX:number;originY:number;x:number;y:number;offset:number;duration:number;active:boolean;canUnplace:boolean};

export function TimeTable({tasks,date,categories,sections,scope,onScopeChange,revealTask,onRevealHandled,nowRequest=false,onNowRequestHandled,completionDisplay='hide',selectedId,onDateChange,onCreate,onReschedule,onUnplace,onCarryOver,onSelect,onOpenTask,externalEvents=[],onImportExternal,onSendExternal,onUpdateExternal,onDeleteExternal,externalBusy=false,googleToolbar}: TimeTableProps) {
  const dateDisplay=useCalendarDateDisplay();
  const macHost=!!window.webkit?.messageHandlers?.slate;
  const tableRef=useRef<HTMLElement>(null);
  const [colorTone,setColorTone]=useState<TimetableTone>('light');
  useLayoutEffect(()=>{
    const table=tableRef.current;if(!table)return;
    const update=()=>setColorTone(timetableTone(getComputedStyle(table).getPropertyValue('--surface')));
    update();const observer=new MutationObserver(update);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','style','class']});
    const shell=table.closest('.app-shell');if(shell)observer.observe(shell,{attributes:true,attributeFilter:['class','style']});
    return()=>observer.disconnect();
  },[]);
  const categoryColors=useMemo(()=>timetableCategoryColors(categories,colorTone),[categories,colorTone]);
  const taskGroupStyle=(task:Task)=>categoryColors.get(task.categoryId)??timetableCategoryColor(213,colorTone);
  const scrollRef = useRef<HTMLDivElement>(null), gridRef = useRef<HTMLDivElement>(null);
  const [laneSplit,setLaneSplit]=useState(()=>{try{return readLaneSplit(localStorage);}catch{return DEFAULT_LANE_SPLIT;}});
  const [splitting,setSplitting]=useState(false),[scrollEdges,setScrollEdges]=useState({left:0,right:0});
  const splitDrag=useRef<{pointerId:number;element:HTMLElement;original:number;offset:number}|null>(null);
  const splitValue=useRef(laneSplit);splitValue.current=laneSplit;
  useEffect(()=>{if(!splitting){try{saveLaneSplit(localStorage,laneSplit);}catch{}}},[laneSplit,splitting]);
  // A real scroll gutter (including macOS overlay scrollbars), not a guessed
  // 14px margin. Header, divider and body use the exact same content width.
  useLayoutEffect(()=>{
    const scroll=scrollRef.current;if(!scroll)return;
    const measure=()=>{const left=scroll.clientLeft,right=scroll.offsetWidth-scroll.clientWidth-left;setScrollEdges(previous=>previous.left===left&&previous.right===right?previous:{left,right});};
    measure();const observer=new ResizeObserver(measure);observer.observe(scroll);
    return()=>observer.disconnect();
  },[]);
  const pendingNow=useRef<string|null>(null),nowColors=useCurrentTimeColors();
  const scrollToNow=()=>{const scroll=scrollRef.current;if(!scroll)return;const now=new Date(),minute=now.getHours()*60+now.getMinutes();scroll.scrollTo({top:Math.max(0,minute*MINUTE_HEIGHT-scroll.clientHeight/3),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};
  const jumpToToday=()=>{const day=dateKey();if(date===day)scrollToNow();else{pendingNow.current=day;onDateChange(day);}};
  const inboxRef=useRef<HTMLElement>(null);
  const [unplaceTarget,setUnplaceTarget]=useState(false);
  const [preview,setPreview] = useState<{id:string;start:number;end:number}|null>(null);
  const [dropMinute,setDropMinute] = useState<number|null>(null), [error,setError] = useState('');
  const [focusedSlot,setFocusedSlot] = useState(32);
  const resize = useRef<{id:string;start:number;end:number;edge:'start'|'end';originMinute:number;x:number;y:number;pointerId:number;element:HTMLElement}|null>(null);
  const [resizingId,setResizingId]=useState<string|null>(null);
  const drag=useRef<TaskDrag|null>(null),dragFrame=useRef<number|null>(null),suppressClickUntil=useRef(0);
  const [draggingId,setDraggingId]=useState<string|null>(null);
  const [listFilter,setListFilter]=useState<'unplaced'|'carry'>('unplaced');
  const [carryBusy,setCarryBusy]=useState(false),[carryMessage,setCarryMessage]=useState('');
  const carrying=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const [listCollapsed,setListCollapsed]=useState(()=>{try{return localStorage.getItem('slate.timetable.listCollapsed')==='true';}catch{return false;}});
  const today=dateKey();
  const selectListFilter=(filter:'unplaced'|'carry')=>{setListFilter(filter);if(filter==='carry'&&date!==today)onDateChange(today);};
  useEffect(()=>{try{localStorage.setItem('slate.timetable.listCollapsed',String(listCollapsed));}catch{}},[listCollapsed]);
  useEffect(()=>{
    const toggleTasks=(event:globalThis.KeyboardEvent)=>{
      const togglePanel=isTimeTableTaskPanelShortcut(event,macHost),cycleFilter=isTimeTableTaskFilterShortcut(event);
      if(event.defaultPrevented||(!togglePanel&&!cycleFilter)||(cycleFilter&&listCollapsed)||document.querySelector('[role="dialog"],.overlay')||(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')))return;
      event.preventDefault();
      if(event.repeat)return;
      cancelSplit();cancelResize();cancelDrag();
      if(togglePanel)setListCollapsed(value=>!value);
      else{
        selectListFilter(listFilter==='unplaced'?'carry':'unplaced');
        requestAnimationFrame(()=>inboxRef.current?.querySelector<HTMLButtonElement>('.timetable-list-filter [aria-pressed="true"]')?.focus({preventScroll:true}));
      }
    };
    window.addEventListener('keydown',toggleTasks);
    return()=>window.removeEventListener('keydown',toggleTasks);
  },[listCollapsed,listFilter,date,today,onDateChange,macHost]);
  const [editingExternal,setEditingExternal]=useState<TimeTableExternalEvent|null>(null);
  const visibleTasks=useMemo(()=>scopedTimetableTasks(tasks,categories,scope),[tasks,categories,scope]);
  const visibleEvents=scope==='all'?externalEvents:[];
  const {placed} = useMemo(()=>tasksForTimeTable(visibleTasks,date,completionDisplay,today),[visibleTasks,date,completionDisplay,today]);
  const unplacedDay=useMemo(()=>tasksForUnplacedDay(visibleTasks,date),[visibleTasks,date]);
  const carryOver=useMemo(()=>tasksForCarryOver(visibleTasks,today),[visibleTasks,today]);
  const carryPlacements=useMemo(()=>tasksForCarryOverPlacement(visibleTasks,today),[visibleTasks,today]);
  const listTasks=listFilter==='carry'?carryOver:unplacedDay;
  const items = useMemo(()=>[
    ...positionOverlaps([...placed,...(preview&&draggingId&&!placed.some(t=>t.id===preview.id)?visibleTasks.filter(t=>t.id===preview.id):[])].map(task=>({id:`task:${task.id}`,task,start:preview?.id===task.id?preview.start:task.scheduledStartMinute!,end:preview?.id===task.id?preview.end:task.scheduledEndMinute!,event:null as TimeTableExternalEvent|null}))),
    ...positionOverlaps(visibleEvents.filter(event=>!event.allDay).map(event=>({id:`google:${event.id}`,task:null as Task|null,start:preview?.id===`google:${event.id}`?preview.start:event.startMinute,end:preview?.id===`google:${event.id}`?preview.end:event.endMinute,event}))),
  ],[placed,visibleEvents,preview,draggingId,visibleTasks]);
  const allDay = visibleEvents.filter(event=>event.allDay);
  const selected = visibleTasks.find(task=>task.id===selectedId);
  const changeScope=(next:TimetableScope)=>{if(next===scope)return;cancelSplit();cancelResize();cancelDrag();setEditingExternal(null);setPreview(null);setDropMinute(null);setCarryMessage('');onSelect('');setError(onScopeChange(next));};
  const placeCarryOver=async()=>{if(carrying.current||!carryPlacements.length)return;carrying.current=true;setCarryBusy(true);setCarryMessage('');setError('');cancelSplit();cancelResize();cancelDrag();onSelect('');try{const result=await onCarryOver(carryPlacements.map(task=>task.id),scope);if(mounted.current){onDateChange(result.date);setCarryMessage(tr('{0}개를 오늘의 이전 시간대에 배치했습니다.',result.count));}}catch(cause){if(mounted.current)setError(cause instanceof Error?cause.message:String(cause));}finally{carrying.current=false;if(mounted.current)setCarryBusy(false);}};
  useEffect(()=>{const key=(event:globalThis.KeyboardEvent)=>{if(event.defaultPrevented||!isTimeTableCarryShortcut(event)||document.querySelector('[role="dialog"],.overlay,[role="menu"]')||(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')))return;event.preventDefault();event.stopPropagation();if(!event.repeat)void placeCarryOver();};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);});
  useEffect(()=>{cancelSplit();cancelResize();cancelDrag();setEditingExternal(null);setPreview(null);setDropMinute(null);setError('');if(pendingNow.current===date){pendingNow.current=null;scrollToNow();}else{pendingNow.current=null;if(scrollRef.current)scrollRef.current.scrollTop=7*60*MINUTE_HEIGHT;}return()=>{if(dragFrame.current!==null)cancelAnimationFrame(dragFrame.current);};},[date]);
  useEffect(()=>{
    if(!revealTask||revealTask.date!==date)return;
    const task=placed.find(task=>task.id===revealTask.id),scroll=scrollRef.current;
    if(!task||!scroll){onRevealHandled();return;}
    scroll.scrollTo({top:Math.max(0,task.scheduledStartMinute!*MINUTE_HEIGHT-scroll.clientHeight/3),behavior:'instant'});
    const block=Array.from(gridRef.current?.querySelectorAll<HTMLElement>('[data-timetable-task]')??[]).find(el=>el.dataset.timetableTask===task.id);
    block?.focus({preventScroll:true});onRevealHandled();
  },[revealTask,date,placed,onRevealHandled]);
  useEffect(()=>()=>{const current=splitDrag.current;splitDrag.current=null;if(current?.element.hasPointerCapture(current.pointerId))current.element.releasePointerCapture(current.pointerId);},[]);
  // Consume the sidebar request after the grid mounts; later calendar visits keep their selected date.
  useEffect(()=>{if(nowRequest){setListFilter('unplaced');jumpToToday();onNowRequestHandled?.();}},[nowRequest]);

  const commit = async(id:string,start:number,end:number) => {
    setError('');
    try { if(id.startsWith('google:')){const event=externalEvents.find(e=>`google:${e.id}`===id);if(!event||!onUpdateExternal)throw new Error(tr("Google 일정을 다시 불러와 주세요."));await onUpdateExternal(event,{startMinute:start,endMinute:end});}else await onReschedule(id,start,end); }
    catch(cause) { setError(cause instanceof Error?cause.message:String(cause)); }
    finally { setPreview(null); }
  };
  const minuteAt = (clientY:number) => (clientY-(gridRef.current?.getBoundingClientRect().top??clientY))/MINUTE_HEIGHT;
  const isOverGrid=(x:number,y:number,google=false)=>{
    const grid=gridRef.current?.getBoundingClientRect(),scroll=scrollRef.current?.getBoundingClientRect();
    return !!grid&&!!scroll&&laneContains(x,grid.left,grid.width,laneSplit,google)&&y>=Math.max(grid.top,scroll.top)&&y<=Math.min(grid.bottom,scroll.bottom);
  };
  function cancelSplit(){
    const current=splitDrag.current;if(!current)return;splitDrag.current=null;
    setLaneSplit(current.original);setSplitting(false);
    if(current.element.hasPointerCapture(current.pointerId))current.element.releasePointerCapture(current.pointerId);
  }
  const startSplit=(event:PointerEvent<HTMLDivElement>)=>{
    if(event.button!==0||splitDrag.current)return;
    const grid=gridRef.current?.getBoundingClientRect();if(!grid||grid.width<=0)return;
    event.preventDefault();event.stopPropagation();cancelResize();cancelDrag();
    const element=event.currentTarget;element.focus({preventScroll:true});
    splitDrag.current={pointerId:event.pointerId,element,original:laneSplit,offset:event.clientX-(grid.left+grid.width*laneSplit)};
    element.setPointerCapture(event.pointerId);setSplitting(true);
  };
  const moveSplit=(event:GesturePointer)=>{
    const current=splitDrag.current,grid=gridRef.current?.getBoundingClientRect();
    if(!current||current.pointerId!==event.pointerId||!grid)return;
    event.preventDefault();setLaneSplit(laneSplitAt(event.clientX-current.offset,grid.left,grid.width));
  };
  const finishSplit=(event:GesturePointer)=>{
    const current=splitDrag.current;if(!current||current.pointerId!==event.pointerId)return;
    moveSplit(event);splitDrag.current=null;setSplitting(false);
    if(current.element.hasPointerCapture(current.pointerId))current.element.releasePointerCapture(current.pointerId);
  };
  const splitKey=(event:KeyboardEvent)=>{
    if(event.ctrlKey||event.metaKey||event.altKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();if(splitDrag.current)cancelSplit();
    setLaneSplit(clampLaneSplit(event.key==='Home'?MIN_LANE_SPLIT:event.key==='End'?MAX_LANE_SPLIT:splitValue.current+(event.key==='ArrowLeft'?-1:1)*(event.shiftKey?0.1:0.02)));
  };
  const updateDragPreview=(current:TaskDrag)=>{
    const inbox=inboxRef.current?.getBoundingClientRect();
    setUnplaceTarget(!!current.canUnplace&&!!inbox&&current.x>=inbox.left&&current.x<=inbox.right&&current.y>=inbox.top&&current.y<=inbox.bottom);
    if(!isOverGrid(current.x,current.y,!!current.external)){setPreview(null);setDropMinute(null);return;}
    const next=moveTimeRange(minuteAt(current.y)-current.offset,current.duration);
    setPreview({id:current.id,...next});setDropMinute(next.start);
  };
  function cancelDrag(){
    const current=drag.current;drag.current=null;
    if(dragFrame.current!==null){cancelAnimationFrame(dragFrame.current);dragFrame.current=null;}
    if(current?.element.hasPointerCapture(current.pointerId))current.element.releasePointerCapture(current.pointerId);
    setDraggingId(null);setPreview(null);setDropMinute(null);setUnplaceTarget(false);
  }
  const scrollDrag=()=>{
    const sizing=resize.current,current=sizing??drag.current,scroll=scrollRef.current;
    if((!sizing&&!drag.current?.active)||!current||!scroll){dragFrame.current=null;return;}
    const bounds=scroll.getBoundingClientRect();
    if(current.x>=bounds.left&&current.x<=bounds.right&&current.y>=bounds.top-64&&current.y<=bounds.bottom+64){
      const edge=32,delta=current.y<bounds.top+edge?-Math.ceil((bounds.top+edge-current.y)/3):current.y>bounds.bottom-edge?Math.ceil((current.y-bounds.bottom+edge)/3):0;
      if(delta){scroll.scrollTop+=Math.max(-12,Math.min(12,delta));if(sizing)updateResizePreview(sizing);else if(drag.current)updateDragPreview(drag.current);}
    }
    dragFrame.current=requestAnimationFrame(scrollDrag);
  };
  const startDrag=(event:PointerEvent<HTMLElement>,task:Task,placedBlock=false)=>{
    if(event.button!==0||resize.current)return;
    event.preventDefault();event.stopPropagation();
    const duration=(task.scheduledDate===date||listFilter==='carry')&&validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute)?task.scheduledEndMinute!-task.scheduledStartMinute!:30;
    const offset=placedBlock?Math.max(0,Math.min(duration,(event.clientY-event.currentTarget.getBoundingClientRect().top)/MINUTE_HEIGHT)):0;
    // Overlap layout can reorder block DOM nodes during a preview. Capture on the
    // stable table instead so reordering never terminates an in-progress drag.
    const capture=tableRef.current;if(!capture)return;
    event.currentTarget.focus({preventScroll:true});
    drag.current={id:task.id,pointerId:event.pointerId,element:capture,originX:event.clientX,originY:event.clientY,x:event.clientX,y:event.clientY,offset,duration,active:false,canUnplace:task.scheduledDate===date&&validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute)};onSelect(task.id);setError('');
  };
  const moveDrag=(event:GesturePointer)=>{
    const current=drag.current;if(!current||current.pointerId!==event.pointerId)return;
    current.x=event.clientX;current.y=event.clientY;
    if(!current.active){if(Math.hypot(current.x-current.originX,current.y-current.originY)<5)return;current.element.setPointerCapture(current.pointerId);current.active=true;setDraggingId(current.id);dragFrame.current=requestAnimationFrame(scrollDrag);}
    event.preventDefault();updateDragPreview(current);
  };
  const finishDrag=(event:GesturePointer)=>{
    const current=drag.current;if(!current||current.pointerId!==event.pointerId)return;
    const changed=current.active&&isOverGrid(event.clientX,event.clientY,!!current.external);
    const inbox=inboxRef.current?.getBoundingClientRect();
    const unplace=current.active&&current.canUnplace&&!!inbox&&event.clientX>=inbox.left&&event.clientX<=inbox.right&&event.clientY>=inbox.top&&event.clientY<=inbox.bottom;
    const next=moveTimeRange(minuteAt(event.clientY)-current.offset,current.duration);
    if(current.active){event.preventDefault();event.stopPropagation();suppressClickUntil.current=Date.now()+350;}
    cancelDrag();
    if(unplace)void runExternal(()=>onUnplace(current.id));
    else if(changed)void commit(current.id,next.start,next.end);
    else if(current.active&&scrollRef.current){const bounds=scrollRef.current.getBoundingClientRect();if(event.clientX>=bounds.left&&event.clientX<=bounds.right&&event.clientY>=bounds.top&&event.clientY<=bounds.bottom)setError(current.external?tr("Google Calendar 열에 놓아 주세요."):tr("오른쪽 ‘오늘 할 일’ 열에 놓아 주세요."));}
  };
  const openTaskKey = (event:KeyboardEvent,task:Task) => {
    if(event.target!==event.currentTarget||!(event.key==='Enter'||event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')))return false;
    event.preventDefault();event.stopPropagation();onOpenTask(task.id);return true;
  };
  const blockKey = (event:KeyboardEvent,task:Task) => {
    if(event.target!==event.currentTarget||openTaskKey(event,task))return;
    if(!['ArrowUp','ArrowDown'].includes(event.key)||event.ctrlKey||event.metaKey||event.altKey)return;
    event.preventDefault();event.stopPropagation();onSelect(task.id);
    const amount=event.key==='ArrowUp'?-SLOT_MINUTES:SLOT_MINUTES;
    const range=event.shiftKey?resizeTimeRange(task.scheduledStartMinute!,task.scheduledEndMinute!+amount):moveTimeRange(task.scheduledStartMinute!+amount,task.scheduledEndMinute!-task.scheduledStartMinute!);
    void commit(task.id,range.start,range.end);
  };
  const updateResizePreview=(current:NonNullable<typeof resize.current>)=>{
    const delta=minuteAt(current.y)-current.originMinute;
    const next=resizeTimeRange(current.start+(current.edge==='start'?delta:0),current.end+(current.edge==='end'?delta:0),current.edge);
    setPreview({id:current.id,...next});
  };
  function cancelResize(){
    const current=resize.current;resize.current=null;
    if(dragFrame.current!==null){cancelAnimationFrame(dragFrame.current);dragFrame.current=null;}
    if(current?.element.hasPointerCapture(current.pointerId))current.element.releasePointerCapture(current.pointerId);
    setResizingId(null);setPreview(null);
  }
  const startResize = (event:PointerEvent<HTMLButtonElement>,task:Task,edge:'start'|'end') => {
    if(event.button!==0||!tableRef.current)return;
    event.preventDefault();event.stopPropagation();cancelDrag();
    event.currentTarget.focus({preventScroll:true});const element=tableRef.current;element.setPointerCapture(event.pointerId);
    resize.current={id:task.id,start:task.scheduledStartMinute!,end:task.scheduledEndMinute!,edge,originMinute:minuteAt(event.clientY),x:event.clientX,y:event.clientY,pointerId:event.pointerId,element};
    setResizingId(task.id);onSelect(task.id);dragFrame.current=requestAnimationFrame(scrollDrag);
  };
  const resizeMove = (event:GesturePointer) => {
    const current=resize.current;if(!current||current.pointerId!==event.pointerId)return;
    event.preventDefault();current.x=event.clientX;current.y=event.clientY;updateResizePreview(current);
  };
  const finishResize = (event:GesturePointer) => {
    const current=resize.current;if(!current||current.pointerId!==event.pointerId)return;
    event.preventDefault();event.stopPropagation();
    const delta=minuteAt(event.clientY)-current.originMinute;
    const next=resizeTimeRange(current.start+(current.edge==='start'?delta:0),current.end+(current.edge==='end'?delta:0),current.edge);
    suppressClickUntil.current=Date.now()+350;cancelResize();void commit(current.id,next.start,next.end);
  };
  const startExternalDrag=(pointer:PointerEvent<HTMLElement>,event:TimeTableExternalEvent)=>{
    if(pointer.button!==0||resize.current||externalBusy||!onUpdateExternal||!event.editable||!event.timeEditable||(pointer.target as HTMLElement).closest('button'))return;
    const capture=tableRef.current;if(!capture)return;pointer.preventDefault();pointer.stopPropagation();pointer.currentTarget.focus({preventScroll:true});
    const duration=event.endMinute-event.startMinute;
    drag.current={id:`google:${event.id}`,external:event,pointerId:pointer.pointerId,element:capture,originX:pointer.clientX,originY:pointer.clientY,x:pointer.clientX,y:pointer.clientY,offset:Math.max(0,Math.min(duration,(pointer.clientY-pointer.currentTarget.getBoundingClientRect().top)/MINUTE_HEIGHT)),duration,active:false,canUnplace:false};onSelect('');setError('');
  };
  const startExternalResize=(pointer:PointerEvent<HTMLButtonElement>,event:TimeTableExternalEvent,edge:'start'|'end')=>{
    if(pointer.button!==0||!tableRef.current||externalBusy||!event.timeEditable)return;
    pointer.preventDefault();pointer.stopPropagation();cancelDrag();pointer.currentTarget.focus({preventScroll:true});const element=tableRef.current;element.setPointerCapture(pointer.pointerId);
    const id=`google:${event.id}`;resize.current={id,start:event.startMinute,end:event.endMinute,edge,originMinute:minuteAt(pointer.clientY),x:pointer.clientX,y:pointer.clientY,pointerId:pointer.pointerId,element};setResizingId(id);dragFrame.current=requestAnimationFrame(scrollDrag);
  };
  const resizeKey=(key:KeyboardEvent,id:string,start:number,end:number,edge:'start'|'end')=>{
    if(!['ArrowUp','ArrowDown'].includes(key.key))return;
    key.preventDefault();key.stopPropagation();const delta=key.key==='ArrowUp'?-SLOT_MINUTES:SLOT_MINUTES;
    const next=resizeTimeRange(start+(edge==='start'?delta:0),end+(edge==='end'?delta:0),edge);
    void commit(id,next.start,next.end);
  };
  const externalKey=(key:KeyboardEvent,event:TimeTableExternalEvent)=>{
    if(key.target!==key.currentTarget||externalBusy)return;
    if(key.key==='Enter'){key.preventDefault();key.stopPropagation();if(event.editable&&onUpdateExternal)setEditingExternal(event);else if(onImportExternal)void runExternal(()=>onImportExternal(event));}
    else if(event.editable&&event.timeEditable&&onUpdateExternal&&['ArrowUp','ArrowDown'].includes(key.key)&&!key.ctrlKey&&!key.metaKey&&!key.altKey){key.preventDefault();key.stopPropagation();const amount=key.key==='ArrowUp'?-15:15,range=key.shiftKey?resizeTimeRange(event.startMinute,event.endMinute+amount):moveTimeRange(event.startMinute+amount,event.endMinute-event.startMinute);void commit(`google:${event.id}`,range.start,range.end);}
  };
  useEffect(()=>{
    const move=(event:globalThis.PointerEvent)=>{if(splitDrag.current)moveSplit(event);else if(resize.current)resizeMove(event);else moveDrag(event);};
    const end=(event:globalThis.PointerEvent)=>{if(splitDrag.current)finishSplit(event);else if(resize.current)finishResize(event);else finishDrag(event);};
    const cancel=(event:globalThis.PointerEvent)=>{if(splitDrag.current?.pointerId===event.pointerId)cancelSplit();};
    const blur=()=>cancelSplit();
    window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',end,true);
    window.addEventListener('pointercancel',cancel,true);window.addEventListener('blur',blur);
    return()=>{window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',end,true);window.removeEventListener('pointercancel',cancel,true);window.removeEventListener('blur',blur);};
  });
  const runExternal = async(work:()=>void|Promise<void>)=>{try{setError('');await work();}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}};
  const taskGroups=[{label:listFilter==='carry'?tr("이전 날짜 미완료"):date===today?tr("오늘"):tr("이 날짜의 할 일"),rows:listTasks}];
  const taskRow=(task:Task)=>{
    const category=categories.find(c=>c.id===task.categoryId)?.name??tr("수집함"),section=sections.find(s=>s.id===task.sectionId)?.name;
    const origin=section?`${category} / ${section}`:category,tags=taskTags(task).map(tag=>'#'+tag).join(' ');
    const previousTime=listFilter==='carry'?`${earliestTaskDate(task)} · ${validTimeRange(task.scheduledStartMinute,task.scheduledEndMinute)?minuteLabel(task.scheduledStartMinute!)+'–'+minuteLabel(task.scheduledEndMinute!):tr("시간 미배치")}`:'';

    return <button type="button" className={`timetable-task-chip ${task.completedAt?'is-complete':''} ${draggingId===task.id?'is-dragging':''}`} style={taskGroupStyle(task) as CSSProperties} draggable={false} key={task.id} data-task-id={task.id} onPointerDown={event=>startDrag(event,task)} onClick={()=>onSelect(task.id)} onDoubleClick={()=>onOpenTask(task.id)} onKeyDown={event=>{openTaskKey(event,task);}} onContextMenu={event=>{event.preventDefault();event.stopPropagation();onOpenTask(task.id);}} aria-pressed={task.id===selectedId} title={`${task.title}\n${origin}${tags?' · '+tags:''}${previousTime?'\n'+previousTime:''}`}>
    <span className="timetable-row-dot" aria-hidden="true">{task.completedAt?'✓':'○'}</span><span className="timetable-task-copy"><strong>{task.title}</strong><span className="timetable-task-origin" title={previousTime?`${origin} · ${previousTime}`:origin}>{origin}{tags&&<span className="timetable-inline-tags">{tags}</span>}{previousTime?` · ${previousTime}`:''}</span></span><small>{placed.some(t=>t.id===task.id)?minuteLabel(task.scheduledStartMinute!):task.deadlineDate===date?(date===today?tr("오늘 마감"):tr("마감")):taskListDate(task,date)&&taskListDate(task,date)!<date?`${Number(taskListDate(task,date)!.slice(5,7))}/${Number(taskListDate(task,date)!.slice(8))}`:''}</small><span className="timetable-row-drag" aria-hidden="true">⠿</span>
  </button>;};

  return <section ref={tableRef} onPointerCancel={event=>{if(splitDrag.current?.pointerId===event.pointerId)cancelSplit();else if(resize.current?.pointerId===event.pointerId)cancelResize();else if(drag.current?.pointerId===event.pointerId)cancelDrag();}} onLostPointerCapture={event=>{if(splitDrag.current?.pointerId===event.pointerId)cancelSplit();else if(resize.current?.pointerId===event.pointerId)cancelResize();else if(drag.current?.pointerId===event.pointerId)cancelDrag();}} className={`time-table ${splitting?'is-splitting':''} ${draggingId?'is-dragging':''} ${draggingId?.startsWith('google:')?'is-google-dragging':''} ${resizingId?'is-resizing':''}`} style={{'--timetable-google-width':`${laneSplit*100}%`,'--timetable-scroll-left':`${scrollEdges.left}px`,'--timetable-scroll-right':`${scrollEdges.right}px`} as CSSProperties} aria-label={tr("타임테이블")} onClickCapture={event=>{if(Date.now()<suppressClickUntil.current){event.preventDefault();event.stopPropagation();}}} onKeyDownCapture={event=>{if(event.key==='Escape'&&(splitDrag.current||drag.current||resize.current)){event.preventDefault();event.stopPropagation();suppressClickUntil.current=Date.now()+350;cancelSplit();cancelResize();cancelDrag();}}}>
    <div className="timetable-toolbar"><div className="timetable-scope" role="group" aria-label={tr('시간표 표시 범위')}>{([['all','전체'],['work','업무'],['personal','업무 외']] as const).map(([value,label])=><button type="button" key={value} disabled={carryBusy} aria-pressed={scope===value} onClick={()=>changeScope(value)}>{tr(label)}</button>)}</div><div className="timetable-date-controls">
      <button type="button" className="secondary" aria-label={tr("시간표 이전 날짜")} onClick={()=>onDateChange(addDays(date,-1))}>‹</button>
      <div className="timetable-date-and-weekday" role="group" aria-label={tr('시간표 날짜와 요일')}><label className="timetable-date-control" title={tr('날짜 선택')}><span className="timetable-date-text" aria-hidden="true">{formatCalendarDate(date,dateDisplay.format,localeTag())}</span><input className="timetable-date-input" type="date" aria-label={tr("시간표 날짜")} aria-describedby="timetable-weekday" value={date} onClick={event=>{try{event.currentTarget.showPicker?.();}catch{}}} onChange={event=>{if(event.target.value)onDateChange(event.target.value);}}/></label><span id="timetable-weekday" className="timetable-weekday">{formatCalendarWeekday(date,dateDisplay.weekday,localeTag())}</span></div>
      <button type="button" className="secondary" aria-label={tr("시간표 다음 날짜")} onClick={()=>onDateChange(addDays(date,1))}>›</button>
      <button type="button" className="secondary" onClick={jumpToToday} title={tr("오늘 날짜와 현재 시간으로 이동")}>{tr("오늘")}</button>
    </div><div className="timetable-toolbar-actions"><button type="button" className="timetable-carry-now" disabled={carryBusy||!carryPlacements.length} aria-busy={carryBusy} aria-keyshortcuts="Control+Shift+B Meta+Shift+B" title={tr('시간이 지정된 이전 할 일만 옮깁니다. 겹치는 시간은 나란히 표시됩니다.')+' · '+(window.webkit?.messageHandlers?.slate?'⌘ ⇧ B':'Ctrl + Shift + B')} onClick={()=>void placeCarryOver()}>{carryBusy?tr('배치 중…'):tr('이전 시간대로 오늘 배치')}<span>{carryPlacements.length}</span></button><button type="button" className="timetable-jump-now" onClick={scrollToNow} style={{background:nowColors.color,color:nowColors.ink,borderColor:nowColors.color}} title={tr("보고 있는 날짜의 현재 시각 위치로 이동")}>{tr("◷ 현재 시간")}</button></div></div>
    {carryMessage&&<p className="timetable-carry-status" role="status">{carryMessage}</p>}
    <div className="timetable-connections">{scope==='all'?googleToolbar:<span className="timetable-scope-hint">{tr('업무는 업무·Work로 시작하는 프로젝트이며, 업무 외에는 나머지 프로젝트와 수집함이 표시됩니다. Google 일정은 전체에서 볼 수 있습니다.')}</span>}</div>
    {error&&<p className="inline-error" role="alert">{tr(error)}</p>}
    <div className={`timetable-layout ${listCollapsed?'is-list-collapsed':''}`}><aside id="timetable-task-panel" hidden={listCollapsed} ref={inboxRef} className={`timetable-unplaced ${unplaceTarget?'is-unplace-target':''}`} aria-label={tr("시간 미배치 할 일")}>
      {unplaceTarget&&<div className="timetable-unplace-hint" role="status">{tr("놓으면 시간 배치 해제")}</div>}
      <h3>{tr("할 일 ")}<span>{listTasks.length}</span></h3>
      <div className="timetable-list-filter" role="group" aria-label={tr("시간표 할 일 목록 필터")} aria-keyshortcuts="Control+Tab" title="Ctrl + Tab"><button className="secondary" aria-pressed={listFilter==='unplaced'} style={listFilter==='unplaced'?{background:nowColors.color,color:nowColors.ink,borderColor:nowColors.color}:undefined} onClick={()=>selectListFilter('unplaced')}>{date===today?tr("오늘 미배치"):tr("이 날짜 미배치")}</button><button className="secondary" aria-pressed={listFilter==='carry'} style={listFilter==='carry'?{background:nowColors.color,color:nowColors.ink,borderColor:nowColors.color}:undefined} onClick={()=>selectListFilter('carry')}>{tr("이전 미완료")}</button></div>
      {listFilter==='carry'&&<p className="timetable-carry-hint">{tr("과거 예정일·마감일이 있는 미완료 중 오늘 시간표에 배치하지 않은 항목입니다.")}</p>}
      <div className="timetable-task-list">{taskGroups.filter(group=>group.rows.length).map(group=><section className="timetable-inbox-group" key={group.label}><h4>{group.label}<span>{group.rows.length}</span></h4>{group.rows.map(taskRow)}</section>)}</div>
      {!listTasks.length&&<p className="timetable-empty">{listFilter==='carry'?tr("이전 날짜의 미완료 할 일이 없습니다."):date===today?tr("오늘 미배치 할 일이 없습니다."):tr("이 날짜의 미배치 할 일이 없습니다.")}</p>}
      <button type="button" className="timetable-add-task" onClick={()=>{const range=createTimeRange(9*60);onCreate(range.start,range.end);}}>{tr("＋ 할 일")}</button>
      {selected&&selected.scheduledDate===date&&onSendExternal&&selected.scheduledStartMinute!==null&&<div className="timetable-selection"><button type="button" className="secondary" onClick={()=>void runExternal(()=>onSendExternal(selected))}>{tr("Google로 보내기")}</button></div>}
    </aside><div className="timetable-day-shell">
      <button type="button" className="timetable-toggle-list" aria-label={listCollapsed?tr("할 일 펼치기"):tr("할 일 접기")} title={`${listCollapsed?tr("할 일 펼치기"):tr("할 일 접기")} · ${macHost?'⌘ + [':'Alt + ['}`} aria-keyshortcuts={macHost?'Meta+[':'Alt+['} aria-expanded={!listCollapsed} aria-controls="timetable-task-panel" onClick={()=>{cancelSplit();cancelResize();cancelDrag();setListCollapsed(value=>!value);}}><span aria-hidden="true">{listCollapsed?'›':'‹'}</span></button>
      <div className="timetable-day">
      <div className="timetable-split-track"><div className="timetable-lane-divider" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={tr("Google Calendar와 오늘 할 일 너비 조절")} aria-valuemin={MIN_LANE_SPLIT*100} aria-valuemax={MAX_LANE_SPLIT*100} aria-valuenow={Math.round(laneSplit*100)} aria-valuetext={tr("Google Calendar {0}%, 오늘 할 일 {1}%",Math.round(laneSplit*100),Math.round((1-laneSplit)*100))} title={tr("좌우로 드래그해 너비 조절 · 두 번 클릭해 반반으로 복원")} onPointerDown={startSplit} onKeyDown={splitKey} onDoubleClick={()=>setLaneSplit(DEFAULT_LANE_SPLIT)}><span aria-hidden="true"/></div></div>
      <div className="timetable-column-headings"><span>Google Calendar</span><span>{tr("오늘 할 일")}</span></div>
      {!!allDay.length&&<div className="timetable-all-day"><span>{tr("Google 종일")}</span>{allDay.map(event=><button type="button" key={event.id} disabled={externalBusy||(!onImportExternal&&!onUpdateExternal)} onClick={()=>{if(event.editable&&onUpdateExternal)setEditingExternal(event);else if(onImportExternal)void runExternal(()=>onImportExternal(event));}}>{event.title}{event.editable?tr(" · 편집"):onImportExternal?tr(" · 가져오기"):''}</button>)}</div>}
      <div className="timetable-scroll" ref={scrollRef}>
        <div className="timetable-canvas" style={{height:DAY_MINUTES*MINUTE_HEIGHT+1}}>
          <div className="timetable-hours-axis" aria-hidden="true">{Array.from({length:25},(_,hour)=><span key={hour} style={{top:hour*60*MINUTE_HEIGHT}}>{minuteLabel(hour*60)}</span>)}</div>
          <div className="timetable-grid" ref={gridRef} role="group" aria-label={tr("{0} 시간 배치", date)} style={{height:DAY_MINUTES*MINUTE_HEIGHT,'--hour-height':`${60*MINUTE_HEIGHT}px`,'--quarter-height':`${SLOT_MINUTES*MINUTE_HEIGHT}px`} as CSSProperties}>
            {Array.from({length:96},(_,slot)=><button key={slot} type="button" className="timetable-slot" aria-label={tr("{0}에 새 할 일", minuteLabel(slot*SLOT_MINUTES))} tabIndex={focusedSlot===slot?0:-1}
              style={{top:slot*SLOT_MINUTES*MINUTE_HEIGHT,height:SLOT_MINUTES*MINUTE_HEIGHT,left:`${laneSplit*100}%`,width:`${(1-laneSplit)*100}%`}}
              onFocus={()=>setFocusedSlot(slot)} onClick={()=>{const next=createTimeRange(slot*SLOT_MINUTES);onCreate(next.start,next.end);}}
              onKeyDown={event=>{if(['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();event.stopPropagation();const next=Math.min(95,Math.max(0,slot+(event.key==='ArrowUp'?-1:1)));setFocusedSlot(next);(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('.timetable-slot')[next])?.focus();}}}/>)}
            <CurrentTimeLine/>{dropMinute!==null&&<div className="timetable-drop-guide" style={{top:dropMinute*MINUTE_HEIGHT}}>{minuteLabel(dropMinute)}</div>}
            {items.map(item=>{const task=item.task,event=item.event,lane=laneBounds(laneSplit,!!event);return <div key={item.id} className={`timetable-block ${item.end-item.start<=30?'compact-block':''} ${item.end-item.start<30?'short-block':''} ${event?'google-block':''} ${event?.editable?'google-editable':''} ${task?.completedAt?'is-complete':''} ${(task?.id??(event?`google:${event.id}`:null))===draggingId?'is-drag-preview':''} ${task?.id===selectedId?'is-selected':''}`}
              role="group" data-timetable-task={task?.id} data-task-id={task?.id} tabIndex={task||(event&&onImportExternal)?0:undefined} aria-label={`${task?.title??event?.title} ${minuteLabel(item.start)}–${minuteLabel(item.end)}${event?tr(" Google 일정"):''}`}
              title={task?`${task.title}\n${categories.find(c=>c.id===task.categoryId)?.name??tr("수집함")}${task.sectionId?' / '+(sections.find(s=>s.id===task.sectionId)?.name??''):''}`:event?.editable?tr("{0} · 더블클릭으로 Google 일정 수정{1}", event.title, event.recurring?tr(" · 이 날짜의 일정만 변경"):''):event&&onImportExternal?tr("{0} · 더블클릭 또는 Tab 선택 후 Enter로 할 일에 가져오기", event.title):undefined}
              style={{...(task?taskGroupStyle(task):{}),top:item.start*MINUTE_HEIGHT,height:Math.max(2,(item.end-item.start)*MINUTE_HEIGHT-2),left:`calc(${(lane.left+item.column*lane.width/item.columns)*100}% + 4px)`,width:`calc(${lane.width*100/item.columns}% - 8px)`} as CSSProperties}
              draggable={false} onPointerDown={pointer=>{if(task)startDrag(pointer,task,true);else if(event)startExternalDrag(pointer,event);}}
              onContextMenu={mouseEvent=>{if(task||event?.editable){mouseEvent.preventDefault();mouseEvent.stopPropagation();if(task)onOpenTask(task.id);else if(event)setEditingExternal(event);}}}
              onFocus={()=>onSelect(task?.id??'')} onClick={()=>onSelect(task?.id??'')}
              onDoubleClick={mouseEvent=>{if(task)onOpenTask(task.id);else if(event&&!(mouseEvent.target as HTMLElement).closest('button')){if(event.editable&&onUpdateExternal&&!externalBusy)setEditingExternal(event);else if(onImportExternal)void runExternal(()=>onImportExternal(event));}}}
              onKeyDown={keyEvent=>{if(task)blockKey(keyEvent,task);else if(event)externalKey(keyEvent,event);}}>
              <strong>{task?.title??event?.title}</strong>{item.end-item.start>=30&&<span className="timetable-block-meta"><span>{minuteLabel(item.start)} — {minuteLabel(item.end)}{event?' · Google':''}</span>{task&&<span className="timetable-block-category" title={categories.find(c=>c.id===task.categoryId)?.name??tr('수집함')}> · {categories.find(c=>c.id===task.categoryId)?.name??tr('수집함')}{taskTags(task).length>0&&<span className="timetable-inline-tags">{taskTags(task).map(tag=>'#'+tag).join(' ')}</span>}</span>}</span>}
              {event&&onImportExternal&&item.end-item.start>=45&&<button type="button" className="timetable-import" onClick={()=>void runExternal(()=>onImportExternal(event))}>{tr("할 일로 가져오기")}</button>}
              {event?.editable&&event.timeEditable&&onUpdateExternal&&(['start','end'] as const).map(edge=><button key={edge} type="button" draggable={false} disabled={externalBusy} className={`timetable-resize ${edge==='start'?'timetable-resize-start':''}`} aria-label={tr(edge==='start'?"{0} Google 시작 시간 조절":"{0} Google 종료 시간 조절",event.title)} onClick={e=>e.stopPropagation()} onPointerDown={e=>startExternalResize(e,event,edge)} onKeyDown={key=>resizeKey(key,`google:${event.id}`,event.startMinute,event.endMinute,edge)}><span/></button>)}
              {task&&(['start','end'] as const).map(edge=><button key={edge} type="button" draggable={false} className={`timetable-resize ${edge==='start'?'timetable-resize-start':''}`} aria-label={tr(edge==='start'?"{0} 시작 시간 조절":"{0} 종료 시간 조절",task.title)} onClick={e=>e.stopPropagation()} onPointerDown={e=>startResize(e,task,edge)} onKeyDown={key=>resizeKey(key,task.id,task.scheduledStartMinute!,task.scheduledEndMinute!,edge)}><span/></button>)}
            </div>;})}
          </div>
        </div>
      </div>
    </div></div></div>
    {editingExternal&&onUpdateExternal&&<GoogleEventEditor onDelete={onDeleteExternal?()=>onDeleteExternal(editingExternal):undefined} event={editingExternal} onClose={()=>setEditingExternal(null)} onSave={changes=>onUpdateExternal(editingExternal,changes)}/>}
  </section>;
}
