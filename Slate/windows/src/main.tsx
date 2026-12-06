import {dayPlanCandidates,dayPlanChanges,nextPlanningMinute,remainingDayPlan,timetablePlanRows,type DayPlan,type DayPlanRequest} from './dayPlan';
import {TaskMap} from './TaskMap';
import {GlobalNavigation} from './GlobalNavigation';
import {isProjectSidebarShortcut} from './sidebarShortcut';
import {SidebarStatus} from './SidebarStatus';
import {GoogleCalendarSyncButton} from './GoogleCalendarSyncButton';
import {ProjectColorPicker} from './ProjectColorPicker';
import {themeById} from './themeCatalog';
import {workspaceData,setProjectLegacy,setProjectColor,autoColorProject,planProjectFamilyColors} from './projectLifecycle';
import {ActivityHistory} from './ActivityHistory';
import {createCommandTransport} from './commandTransport';
import {describeOperation,mutationBaselines} from './operationModel';
import {OperationHistory} from './OperationHistory';
import {OrganizationManager} from './OrganizationManager';
import {V2Dialog} from './V2Dialog';
import {ListMoveDialog,planListMove} from './ListMoveDialog';
import {reorderLists,validateOrganizationName} from './organizationModel';
import {setTaskPriority,taskPriorityValue} from './eisenhowerModel';
import {ddayCalendarLabel,validDdayItems} from './ddayCalendarModel';
import {TaskTags} from './TaskTags';
import {SettingsHistory,type HistoryView} from './SettingsHistory';
import {TagLibrary} from './TagLibrary';
import {knownTaskTags} from './taskTagModel';
import {isTodayTimeTableShortcut} from './timetableShortcut';
import {LANGUAGES,useLanguage,initializeLanguage,flushLanguageSettings,t as tr,localeTag} from './i18n';
import {CalendarDateSettings} from './CalendarDateSettings';
import {calendarDateLabel} from './calendarDates';
import {useCalendarDateDisplay} from './calendarDatePreferences';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {bridge} from './bridge';
import {active,addDays,compare,createCategory,createSection,dateKey,dDay,dayDifference,moveSection,restoreTask,restoreGroup,taskGroupKey,tombstone,visibleTasks} from './domain';
import {moveTasksInView} from './taskReorder';
import {syncEngine} from './sync';
import {SyncServiceInfo} from './SyncServiceInfo';
import {hideSyncConflictCopies,isSyncConflictCopy} from './syncKeepBoth';
import {prepareQuickTask,prepareTimeBlockWithGroup,prepareQuickTaskEdit,editableTaskTitle} from './quickTask';
import {timeBlockProjectKey,timeBlockProjectMatches} from './timeBlockClassificationModel';
import {QuickTaskInput} from './QuickTaskInput';
import {DdayCreateInput} from './DdayCreateInput';
import {ddayCreationContext,ddayCreationError} from './ddayCreation';
import {taskListDate} from './taskDates';
import {Routines} from './Routines.tsx';
import {EisenhowerMatrix} from './EisenhowerMatrix';
import {InboxTabs,InboxUnclassified,type InboxTab} from './InboxUnclassified';
import {regularData} from './routines';
import {withProjectHistory} from './projectHistory';
import {ProjectHistory} from './ProjectTimeline';
import {RecoveryView} from './RecoveryView';
import {withRecoveryHistory,recoveryItems,planRecovery,type RecoveryItem} from './recovery';
import {isSettingsShortcut} from './settingsShortcut';
import {loadAppearance,saveAppearance,type Appearance} from './appearance';
import {CLASSIC_SECTION_BAND} from './themeCatalog';
import './project-history.css';
import {DdayTimeline} from './DdayTimeline.tsx';
import {ddayRangeEnd,ddayRangeKey,parseDdayRange,tasksInDdayRange,type DdayRange} from './ddayRange';
import {DdayCalendar} from './DdayCalendar';
import {ddayDisplayKey,parseDdayDisplay,type DdayDisplay} from './ddayCalendarModel';
import {CategorySearch} from './CategorySearch';
import {CategorySidebar} from './CategorySidebar';
import {sidebarCategories,hasManualCategoryOrder,reorderCategories,moveCategory,resetCategoryOrder} from './categoryOrder';
import {DeadlineBadge} from './DeadlineBadge';
import {transferChecklistItems} from './checklistTransfer';
import {TaskDetail} from './TaskDetail';
import {TaskDatePicker} from './TaskDatePicker';
import {isTaskDateShortcut,planTaskScheduledDate} from './taskDatePickerModel';
import {AttachmentManager} from './AttachmentManager';
import {loadAttachments,saveAttachments,type Attachment} from './attachments';
import {moveSectionToCategory} from './domain';
import {dropTasks,selectRange} from './taskSelection';
import {extendSelection,moveSelection} from './taskSelection';
import {CategoryContextMenu,SectionContextMenu,ConfirmCategoryDelete,TrashGroups} from './CategoryControls';
import {DdayContextMenu,ConfirmDdayRemoval} from './DdayItemMenu';
import {canCompleteTask,canUseTaskQuickActions,ddayTogglePatch,planDdayRemoval,type DdayRemovalPlan} from './ddayActions';
import {MonthCalendar} from './MonthCalendar';
import {TimeTable,type TimeTableExternalEvent} from './TimeTable.tsx';
import {StudyPlanDialog,studySessionTitle} from './StudyPlanDialog';
import {savedStudyPlans,sortStudyTasks,studyPlanChanges,type SavedStudyPlan,type StudySession} from './studyPlan';
import {ExamPlanDialog,StageAssignmentDialog} from './ExamPlanDialog';
import {examChanges,isStudySlot,normalizeStudyChanges,patchStudySlot,stageAssignmentChanges,studyDetails,studyProjections,type ExamPreview} from './examPlan';
import {useStudyExchange} from './studyExchange';
import {StudyPlanView,StudyTaskList} from './StudyPlanView';
import {timetableCandidates,planCarryOverToToday,validTimeRange} from './timetable';
import {readTimetableScope,scopedTimetableTasks,timetableCreationCategory,timetableScopeKey,type TimetableScope} from './timetableScope';
import {TimeBlockClassification} from './TimeBlockClassification';
import {ProjectOverview} from './ProjectOverview';
import {ProjectTitle} from './ProjectTitle';
import {projectOverviewStats} from './projectOverviewModel';
import {parseTaskNotes,formatTaskNotes,setSubtaskCompleted} from './subtasks';
import {useGoogleCalendar,flushGoogleCalendarSettings,googleEventUrl,type GoogleDayEvent} from './googleCalendar';
import {GoogleCalendarSettings,GoogleCalendarToolbar} from './GoogleCalendarSettings';

import {useTheme,MythThemeIdentity,flushThemeSettings} from './themes';
import {ThemeSettings} from './ThemeSettings';
import {useCompletionDisplay,flushCompletionDisplaySettings} from './completionPreferences';
import {CompletionHistory,type CompletionEntry} from './completionHistory';
import type {Category,Change,CompletionDisplay,Metadata,Section,Snapshot,Task,View} from './types';
import './style.css';
import './layout.css';
import './features.css';
import './themes.css';
import './workspace-v04.css';
import './myth-refinement.css';
import './things-layout.css';
import './timetable-refinement.css';
import './sidebar-layout.css';
import './detail-polish.css';
import './workspace-refresh.css';
import './sidebar-footer.css';
import './product-v2.css';
import './project-sidebar.css';

const isMacHost=!!window.webkit?.messageHandlers?.slate;
// macOS secondary clicks can emit both contextmenu and a Control-primary click.
const isMacContextClick=(event:React.MouseEvent)=>isMacHost&&event.ctrlKey&&event.button===0;
function Icon({name,size=20}:{name:string;size?:number}){
  const paths:Record<string,React.ReactNode>={
    inbox:<><path d="M4 4h16l2 11v5H2v-5L4 4Z"/><path d="M2 15h6l2 3h4l2-3h6"/></>,
    today:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
    upcoming:<><path d="M5 4h14v17H5zM8 2v4m8-4v4M5 9h14m-7 3 3 3-3 3m-3-3h6"/></>,
    calendar:<><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M7 2v4m10-4v4M3 10h18M8 14h1m6 0h1m-8 4h1m6 0h1"/></>,
    study:<><path d="M12 6c-3-3-6-3-10-2v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-4-1-7-1-10 2Zm0 0v15"/></>,
    timetable:<><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 3v18M3 9h18M3 15h18m9-9h5m-5 6h3m-3 6h6"/></>,
    completed:<><rect x="3" y="3" width="18" height="18" rx="5"/><path d="m7 12 3 3 7-7"/></>,
    trash:<><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>,
    plus:<path d="M12 5v14M5 12h14"/>,search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    'sort-alpha':<><path d="M3 20V4m-2 3 2-3 2 3M10 10l3-7 3 7m-5-2h4m-5 6h6l-6 7h6"/></>,
    'sort-manual':<><path d="M4 3v18m-3-3 3 3 3-3M11 6h10M11 12h7M11 18h4"/></>,
    folder:<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10H3V6Z"/>,
    'collapse-sidebar':<><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18m7-13-4 4 4 4"/></>,
    'expand-sidebar':<><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18m4-13 4 4-4 4"/></>,
    map:<><rect x="2" y="9" width="6" height="6" rx="1.5"/><path d="M8 12h4V5h4m-4 7v7h4"/><rect x="16" y="2" width="6" height="6" rx="1.5"/><rect x="16" y="16" width="6" height="6" rx="1.5"/></>,
    matrix:<><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h18"/></>,
    tag:<><path d="M3 3h8l10 10-8 8L3 11Z"/><circle cx="7.5" cy="7.5" r="1"/></>,
    settings:<><circle cx="12" cy="12" r="3"/><path d="m9 3 6 0 1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1 1-3Z"/></>,
    edit:<path d="m4 16 11-11 4 4-11 11-5 1 1-5ZM13 7l4 4"/>,close:<path d="m6 6 12 12M18 6 6 18"/>,chevron:<path d="m9 5 7 7-7 7"/>,
    cloud:<path d="M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13-1 5 5 0 0 1 0 11H6Z"/>,
    check:<path d="m5 12 4 4L19 6"/>,notes:<><path d="M6 3h12v18H6zM9 8h6m-6 4h6m-6 4h4"/></>,
    flag:<><path d="M5 21V3m0 1c6-4 8 4 14 0v9c-6 4-8-4-14 0"/></>,
    keyboard:<><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h1m4 0h1m4 0h1M6 13h1m4 0h1m4 0h1M7 16h10"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]??paths.folder}</svg>;
}
const formatMinute=(minute:number)=>`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`;
const EMPTY:Snapshot={categories:[],sections:[],tasks:[]};
type SettingsTab='general'|'calendar'|'sync'|'shortcuts'|'history';
const SHORTCUTS:[string,string][]=[
  ...(isMacHost?[[ '⌘ + ⇧ + C','선택한 할 일의 예정일 선택 · 방향키 이동 · Enter 저장' ] as [string,string]]:[]),
  [isMacHost?'⌘ ,':'Ctrl + ,','설정 열기'],
  ['Ctrl + /',tr('프로젝트 사이드바 열기 / 닫기')],
  ['Ctrl + Shift + T','오늘 타임테이블의 현재 시간으로 이동'],
  [isMacHost?'⌘ + Shift + B':'Ctrl + Shift + B',tr('이전 시간대로 오늘 배치')],
  [isMacHost?'⌘ + [':'Alt + [',tr('타임테이블의 왼쪽 할 일 패널 열기 / 닫기')],
  [isMacHost?'⌃ + Tab':'Ctrl + Tab',tr('열린 할 일 패널에서 미배치 / 이전 미완료 전환')],
  ['Ctrl + 1…9','현재 순서의 첫 번째~아홉 번째 상단 탭 열기'],['Ctrl + 0 / Ctrl + Shift + 1…2','현재 순서의 열 번째~열두 번째 상단 탭 열기'],['Ctrl + 드래그','상단 탭 순서 변경 · 숫자 단축키도 함께 변경'],
  ['↑ / ↓',tr("목록에서 할 일 선택")],['Shift + ↑ / ↓',tr("할 일 여러 개 범위 선택")],
  [isMacHost?'⌘ ↑ / ↓':'Ctrl + ↑ / ↓',tr('선택한 할 일 이동 · 섹션 경계 넘기기')],[isMacHost?'⌘ 클릭':'Ctrl + 클릭',tr('할 일 선택 추가 / 해제')],['Ctrl + Shift + ↑ / ↓',tr("선택한 섹션 이동")],['← / →',tr("선택한 섹션 접기 / 펼치기")],
  ['Ctrl + ↑ / ↓',tr('하위 할 일 편집 중 항목 순서 변경')],
  ['Ctrl + K',tr("완료 / 완료 해제")],['Space',tr("완료 / 완료 해제")],[isMacHost?'⌘ Z':'Ctrl + Z',tr("완료·삭제·D-Day 되돌리기")],
  ['Ctrl + Shift + L',tr('상세 패널에서 하위 할 일 입력 시작')],['Ctrl + N',tr("새 할 일 만들기 / 하위 할 일 편집 중에는 하위 항목 추가")],['Ctrl + Shift + N',tr("새 섹션 만들기")],['Enter',tr("선택한 할 일 바로 수정")],['Ctrl + Enter',tr("할 일 상세 정보 열기")],
  ['Ctrl + S',tr("마감일을 오늘로 설정")],['Ctrl + D',tr("일반 할 일에서 D-Day 등록 / 해제")],['Ctrl + Shift + D',tr("D-Day 화면으로 이동")],['Ctrl + Shift + M',tr("선택한 할 일 또는 섹션 이동")],
  ['Ctrl + Backspace',tr("선택한 할 일 휴지통으로 이동")],[tr("Delete"),tr("선택한 할 일 휴지통으로 이동")],
  ['Ctrl + F',tr("카테고리·할 일 검색")],[tr("Alt + ← / 마우스 뒤로"),tr("타임테이블에서 이전 캘린더로 돌아가기")],[tr("Alt + → / 마우스 앞으로"),tr("캘린더에서 이전 타임테이블로 다시 이동")],['Ctrl + − / +',tr("화면 축소 / 확대")],['Ctrl + Shift + 0',tr("화면 배율 100%")],['Esc',tr("입력 취소 또는 창 닫기")]
];
const NAV:{id:View;label:string;icon:string}[]=[{id:'timetable',label:'Time Table',icon:'timetable'},{id:'study',label:'공부 계획',icon:'study'},{id:'inbox',label:tr("수집함"),icon:'inbox'},{id:'today',label:tr("오늘"),icon:'today'},{id:'upcoming',label:tr("예정"),icon:'upcoming'},{id:'dday',label:'D-Day',icon:'flag'},{id:'calendar',label:tr("캘린더"),icon:'calendar'},{id:'matrix',label:'매트릭스',icon:'matrix'},{id:'routines',label:tr("루틴"),icon:'completed'},{id:'attachments',label:tr("첨부파일"),icon:'notes'}];
type Draft={categoryId:string;sectionId:string|null;newSectionName?:string|null;newSectionProject?:string|null;afterId?:string|null;scheduledDate?:string|null;deadlineDate?:string|null;ddayEnabled?:boolean;scheduledStartMinute?:number|null;scheduledEndMinute?:number|null;title:string};
type NamedEditor={kind:'category'|'section';id?:string;categoryId?:string;name:string};

function App(){
  const dateDisplay=useCalendarDateDisplay();
  useLanguage();useEffect(()=>{void initializeLanguage();},[]);
  const {themeId,setTheme,error:themeError}=useTheme();
  const [appearance,setAppearance]=useState<Appearance>(()=>loadAppearance());
  const changeAppearance=(value:Appearance)=>{try{saveAppearance(value);setAppearance(value);}catch{inform('화면 스타일을 저장하지 못했습니다.');}};
  const {completionDisplay,setCompletionDisplay,error:completionDisplayError}=useCompletionDisplay();
  const completionHistory=useRef(new CompletionHistory());
  const lastCompletionTime=useRef(0);
  const [storedData,setData]=useState<Snapshot>(EMPTY),dataRef=useRef(storedData);
  const [showConflictCopies,setShowConflictCopies]=useState(false);
  const displayedData=useMemo(()=>showConflictCopies?storedData:hideSyncConflictCopies(storedData),[storedData,showConflictCopies]);
  const hasConflictCopies=useMemo(()=>storedData.tasks.some(task=>isSyncConflictCopy(task.id)),[storedData.tasks]);
  const [manualTaskGroups,setManualTaskGroups]=useState<string[]>(()=>{try{const saved=JSON.parse(localStorage.getItem('slate.manualTaskGroups.v1')??'[]');return Array.isArray(saved)?saved.filter((id):id is string=>typeof id==='string'):[];}catch{return [];}});
  const manualGroupsRef=useRef(manualTaskGroups);
  const data={...workspaceData(regularData(displayedData)),manualTaskGroups};
  useEffect(()=>{manualGroupsRef.current=manualTaskGroups;try{localStorage.setItem('slate.manualTaskGroups.v1',JSON.stringify(manualTaskGroups));}catch{}},[manualTaskGroups]);
  const [loading,setLoading]=useState(true),[fatal,setFatal]=useState(''),[view,setView]=useState<View>(()=>{try{return localStorage.getItem('slate.openTaskMap')==='true'?'map':'timetable';}catch{return 'timetable';}});
  useEffect(()=>{try{localStorage.setItem('slate.openTaskMap',String(view==='map'));}catch{}},[view]);
  const [mapReveal,setMapReveal]=useState<string|null>(null);
  const [inboxTab,setInboxTab]=useState<InboxTab>('list');
  const [attachments,setAttachments]=useState<Attachment[]>(()=>loadAttachments());
  const [selected,setSelectedFocus]=useState<string|null>(null),[selectedSection,setSelectedSection]=useState<string|null>(null);
  const [selection,setSelection]=useState<string[]>([]),selectionAnchor=useRef<string|null>(null);
  const setSelected=(id:string|null)=>{setSelectedFocus(id);setSelection(id?[id]:[]);selectionAnchor.current=id;};
  const [collapsedSections,setCollapsedSectionsState]=useState<Set<string>>(()=>new Set());
  const collapsedSectionsRef=useRef(collapsedSections);
  const setCollapsedSections=(update:(current:Set<string>)=>Set<string>)=>{const next=update(collapsedSectionsRef.current);collapsedSectionsRef.current=next;setCollapsedSectionsState(next);};
  const userToggledSections=useRef(new Set<string>());
  useEffect(()=>{setCollapsedSections(current=>{const next=new Set(current);let changed=false;for(const section of displayedData.sections.filter(s=>!s.deletedAt)){if(userToggledSections.current.has(section.id))continue;const rows=displayedData.tasks.filter(t=>!t.deletedAt&&t.sectionId===section.id);if(rows.length>0&&rows.every(t=>!!t.completedAt)&&!next.has(section.id)){next.add(section.id);changed=true;}}return changed?next:current;});},[displayedData.sections,displayedData.tasks]);
  const [sectionJump,setSectionJump]=useState<{id:string}|null>(null);
  const expandSection=(id:string)=>{userToggledSections.current.add(id);setCollapsedSections(current=>{const next=new Set(current);next.delete(id);return next;});};
  const [moveIds,setMoveIds]=useState<string[]|null>(null);
  const draggingTasks=useRef<string[]>([]),[dragging,setDragging]=useState(false);
  const endTaskDrag=()=>{draggingTasks.current=[];setDragging(false);document.querySelectorAll('.task-drop-target').forEach(el=>el.classList.remove('task-drop-target'));};
  const [movingSection,setMovingSection]=useState<string|null>(null),sectionMoveBusy=useRef(false);
  const [detailId,setDetailId]=useState<string|null>(null),[draft,setDraft]=useState<Draft|null>(null),[named,setNamed]=useState<NamedEditor|null>(null);
  const [datePicker,setDatePicker]=useState<{id:string;title:string;date:string|null;anchor:HTMLElement|null}|null>(null);
  const [inlineEdit,setInlineEdit]=useState<{id:string;value:string}|null>(null),[timeDraft,setTimeDraft]=useState(false);
  const [sectionMenu,setSectionMenu]=useState<{id:string;x:number;y:number}|null>(null);
  const [categoryMenu,setCategoryMenu]=useState<{id:string;x:number;y:number}|null>(null),[deleteCategoryId,setDeleteCategoryId]=useState<string|null>(null);
  const [ddayMenu,setDdayMenu]=useState<{id:string;x:number;y:number}|null>(null);
  const [removeDdayId,setRemoveDdayId]=useState<string|null>(null),[ddayRemovalBusy,setDdayRemovalBusy]=useState(false),[ddayRemovalError,setDdayRemovalError]=useState('');
  const ddayRemovalPending=useRef(false);
  const [ddayGroup,setDdayGroup]=useState('all');
  const [ddayRange,setDdayRange]=useState<DdayRange>(()=>{try{return parseDdayRange(localStorage.getItem(ddayRangeKey),dateKey());}catch{return parseDdayRange(null,dateKey());}});
  useEffect(()=>{try{localStorage.setItem(ddayRangeKey,JSON.stringify(ddayRange));}catch{}},[ddayRange]);
  const [ddayDisplay,setDdayDisplay]=useState<DdayDisplay>(()=>{try{return parseDdayDisplay(localStorage.getItem(ddayDisplayKey));}catch{return 'timeline';}});
  const [ddayCalendarMonth,setDdayCalendarMonth]=useState(dateKey().slice(0,7));
  useEffect(()=>{try{localStorage.setItem(ddayDisplayKey,ddayDisplay);}catch{}},[ddayDisplay]);
  const changeDdayDisplay=(next:DdayDisplay)=>{void closeInline.current().then(saved=>{if(!saved)return;setDdayDisplay(next);setDdayMenu(null);setSelected(null);setDetailId(null);});};
  const [calendarReturn,setCalendarReturn]=useState<{month:string;day:string}|null>(null);
  const [calendarForward,setCalendarForward]=useState<{month:string;day:string;timeDay:string}|null>(null);
  const historyPending=useRef(false);
  const [timeTableDay,setTimeTableDay]=useState(dateKey());
  const [studyPlanOpen,setStudyPlanOpen]=useState(false);
  const [legacyStudyDialog,setLegacyStudyDialog]=useState(false);
  const [appendStudy,setAppendStudy]=useState<SavedStudyPlan|null>(null);
  const [assignStage,setAssignStage]=useState<{task:Task;exam:Task}|null>(null);
  const detailsByStudyTask=useMemo(()=>studyDetails(storedData),[storedData]);
  const studySlots=useMemo(()=>studyProjections(storedData,timetableCandidates(workspaceData(regularData(displayedData))),detailsByStudyTask),[storedData,displayedData,detailsByStudyTask]);
  const datedStudySlots=useMemo(()=>[...studySlots.values()].map(slot=>slot.task).filter(task=>task.scheduledDate),[studySlots]);
  const [studyPlanStart,setStudyPlanStart]=useState({date:dateKey(),categoryId:'inbox'});
  const studyPlans=useMemo(()=>savedStudyPlans(storedData,workspaceData(regularData(displayedData))),[storedData,displayedData]);
  const [timeTableScope,setTimeTableScope]=useState<TimetableScope>(()=>{try{return readTimetableScope(localStorage);}catch{return 'all';}});
  const [timeTableReveal,setTimeTableReveal]=useState<{id:string;date:string}|null>(null);
  const [timeTableNowRequest,setTimeTableNowRequest]=useState(true);
  const googleCalendar=useGoogleCalendar(timeTableDay);
  const dayCalendar={
    day:timeTableDay,
    ready:googleCalendar.loadedDay===timeTableDay&&!googleCalendar.busy,
    events:googleCalendar.events.filter(event=>event.scheduledDate===timeTableDay),
  };
  const liveDayCalendar=useRef(dayCalendar);
  liveDayCalendar.current=dayCalendar;
  const inlineSubmission=useRef(false),closeInline=useRef<()=>Promise<boolean>>(async()=>true);
  const [query,setQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false),searchRef=useRef<HTMLInputElement>(null);
  const [categoryResultIndex,setCategoryResultIndex]=useState(0);
  const [categorySearch,setCategorySearch]=useState(false);
  const [today,setToday]=useState(dateKey()),[calendarDay,setCalendarDay]=useState(dateKey()),[month,setMonth]=useState(dateKey().slice(0,7));
  const [tagLibrary,setTagLibrary]=useState(false);
  const [toast,setToast]=useState(''),[saving,setSaving]=useState(0),[settings,setSettings]=useState(false),[settingsSurface,setSettingsSurface]=useState<'general'|'theme'>('general'),[settingsTab,setSettingsTab]=useState<SettingsTab>('general');
  const [historyProjectId,setHistoryProjectId]=useState<string|null>(null);
  const [activityArea,setActivityArea]=useState<string|null>(null);
  const [organizationOpen,setOrganizationOpen]=useState(false),[organizationProject,setOrganizationProject]=useState<string|null>(null),[projectColorId,setProjectColorId]=useState<string|null>(null);
  const [operationsOpen,setOperationsOpen]=useState(false),[completionPrompt,setCompletionPrompt]=useState<string[]|null>(null);
  const [listFilter,setListFilter]=useState<string|null>(null);
  const [categoryOrderMode,setCategoryOrderMode]=useState<'name'|'manual'>(()=>{try{return localStorage.getItem('slate.categoryOrderMode.v2')==='name'?'name':'manual';}catch{return 'manual';}});
  useEffect(()=>{try{localStorage.setItem('slate.categoryOrderMode.v2',categoryOrderMode);}catch{}},[categoryOrderMode]);
  const [sidebarWidth,setSidebarWidth]=useState(()=>{try{return Math.min(320,Math.max(240,Number(localStorage.getItem('slate.sidebarWidth.v3'))||280));}catch{return 280;}});
  const [sidebarCollapsed,setSidebarCollapsed]=useState(()=>{try{return localStorage.getItem('slate.projectSidebar.collapsed.v1')==='true';}catch{return false;}});
  useEffect(()=>{try{localStorage.setItem('slate.projectSidebar.collapsed.v1',String(sidebarCollapsed));}catch{}},[sidebarCollapsed]);
  const sidebarResize=useRef<{x:number;width:number}|null>(null);
  const toggleProjectSidebar=()=>{sidebarResize.current=null;setSidebarCollapsed(value=>!value);};
  useEffect(()=>{try{localStorage.setItem('slate.sidebarWidth.v3',String(sidebarWidth));}catch{}},[sidebarWidth]);
  const openSettings=(tab:SettingsTab='general')=>{setSettingsSurface('general');setHistoryProjectId(null);setSettingsTab(tab);setSettings(true);};
  useEffect(()=>{const open=()=>{if(document.querySelector('.quick-classification'))return;setSettingsSurface('general');setHistoryProjectId(null);setSettingsTab('general');setSettings(true);};window.addEventListener('slate-settings',open);return()=>window.removeEventListener('slate-settings',open);},[]);
  const [syncStatus,setSyncStatus]=useState<Awaited<ReturnType<typeof syncEngine.getStatus>>|null>(null);
  const queue=useRef(Promise.resolve());
  const commandClient=useRef<ReturnType<typeof createCommandTransport>|null>(null);
  if(!commandClient.current&&!isMacHost)commandClient.current=createCommandTransport({read:()=>{const raw=localStorage.getItem('slate.pendingCommand.v2');if(!raw||raw==='null')return null;const value=JSON.parse(raw);if(!value||!['mutation','operations.undo','operations.redo','operations.undoPriority'].includes(value.method)||typeof value.args?.clientCommandId!=='string')throw Error('보류 중인 요청을 확인하지 못했습니다.');return value;},write:value=>localStorage.setItem('slate.pendingCommand.v2',JSON.stringify(value))},bridge);
  const [uncertainCommand,setUncertainCommand]=useState(()=>!!commandClient.current?.pending);
  const draftSubmission=useRef(false);
  const carryPlacement=useRef<Promise<{date:string;count:number}>|null>(null);
  const writeError=useRef(false);
  const categoryId=view==='inbox'?'inbox':view.startsWith('category:')?view.slice(9):'inbox';
  const selectedStudySlot=detailId?studySlots.get(detailId):undefined;
  const category=data.categories.find(c=>c.id===categoryId),task=selectedStudySlot?.task??data.tasks.find(t=>t.id===detailId);
  const attachmentTaskId=selectedStudySlot?.parent.id??task?.id;
  const canLinkStudy=isMacHost||!!window.__SLATE_TEST_BRIDGE__;
  const timetableTasks=[...timetableCandidates(data),...datedStudySlots];
  const inboxTriage=view==='inbox'&&!query&&inboxTab==='unclassified';
  const allShown=visibleTasks(data,view,today,view==='timetable'?timeTableDay:calendarDay,query,completionDisplay);
  const allDdayTasks=visibleTasks(data,'dday',today,calendarDay,'',completionDisplay);
  const importantDdays=validDdayItems(scopedTimetableTasks(allDdayTasks,data.categories,view==='timetable'?timeTableScope:'all')).filter(task=>!task.completedAt&&taskPriorityValue(task).important===true).sort((a,b)=>a.deadlineDate!.localeCompare(b.deadlineDate!)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
  const effectiveDdayGroup=ddayGroup==='all'||data.categories.some(category=>category.id===ddayGroup&&!category.deletedAt)?ddayGroup:'all';
  const unboundedShown=view==='dday'&&effectiveDdayGroup!=='all'?allShown.filter(task=>task.categoryId===effectiveDdayGroup):allShown;
  const filteredShown=view==='dday'&&ddayDisplay==='timeline'?tasksInDdayRange(unboundedShown,ddayRange,today):inboxTriage?unboundedShown.filter(task=>!task.completedAt):unboundedShown;
  const shown=!query&&view.startsWith('category:')&&listFilter?filteredShown.filter(t=>t.sectionId===listFilter):filteredShown;
  const ddayRangeTasks=tasksInDdayRange(allDdayTasks,ddayRange,today);
  const studyTimelineEnd=ddayRangeEnd(ddayRange,today);
  const studyTimelineRows=view==='dday'&&ddayDisplay==='timeline'&&!query?sortStudyTasks([...studyPlans.flatMap(plan=>plan.sessions),...datedStudySlots].filter(task=>
    task.scheduledDate&&(effectiveDdayGroup==='all'||task.categoryId===effectiveDdayGroup)
    &&(completionDisplay==='strike'||!task.completedAt)
    &&(studyTimelineEnd===null||(ddayRange.mode==='due'?task.scheduledDate<=today:task.scheduledDate>=today&&task.scheduledDate<=studyTimelineEnd)))):[];
  const changeDdayRange=(next:DdayRange)=>{void closeInline.current().then(saved=>{if(!saved)return;setDdayRange(next);setSelected(null);setDetailId(null);setDdayMenu(null);});};
  const sectionView=!inboxTriage&&!query&&(view==='inbox'||view.startsWith('category:'));
  const categorySections=active(data.sections).filter(s=>s.categoryId===categoryId&&(!listFilter||s.id===listFilter));
  const projectTasks=timetableCandidates(data).filter(task=>task.categoryId===categoryId);
  const navigationSection=selectedSection??data.tasks.find(task=>task.id===selected&&!task.deletedAt)?.sectionId??null;
  const jumpToProjectSection=(id:string)=>{if(draft)return;void closeInline.current().then(saved=>{const target=dataRef.current.sections.find(section=>section.id===id&&!section.deletedAt);if(!saved||!target)return;navigate(target.categoryId==='inbox'?'inbox':`category:${target.categoryId}`);expandSection(id);setSelected(null);setSelectedSection(id);setListFilter(id);setDetailId(null);setSectionJump({id});});};
  const keyboardShown=sectionView?shown.filter(t=>!t.sectionId||!collapsedSections.has(t.sectionId)):shown;
  const unfinishedShown=shown.filter(item=>!item.completedAt);
  const selectedIds=selection.filter(id=>keyboardShown.some(t=>t.id===id));
  const completeSelected=()=>{
    const targets=selectedIds.map(id=>dataRef.current.tasks.find(t=>t.id===id)).filter((t):t is Task=>!!t);
    if(targets.some(t=>!t.completedAt&&parseTaskNotes(t.notes).subtasks.some(s=>!s.completed))){setCompletionPrompt(targets.filter(t=>!t.completedAt).map(t=>t.id));return;}
    const ids=new Set(selection);let entries:{id:string;at:string}[]=[],count=0,undo=false;
    void mutate(current=>{
      entries=[];const normal=regularData(current);
      const candidates=normal.tasks.filter(t=>ids.has(t.id)&&!t.deletedAt&&normal.categories.some(c=>c.id===t.categoryId&&!c.deletedAt)&&(!t.sectionId||normal.sections.some(s=>s.id===t.sectionId&&!s.deletedAt)));
      undo=candidates.length>0&&candidates.every(t=>!!t.completedAt);
      const changed=candidates.filter(t=>undo||!t.completedAt);count=changed.length;
      return changed.map(t=>{
        lastCompletionTime.current=Math.max(Date.now(),lastCompletionTime.current+1);
        const at=new Date(lastCompletionTime.current).toISOString();if(!undo)entries.push({id:t.id,at});
        return {entity:'tasks' as const,value:{...t,completedAt:undo?null:at,updatedAt:at}};
      });
    }).then(()=>{entries.forEach(e=>completionHistory.current.record(e.id,e.at));if(count){setDetailId(null);inform(undo?tr("{0}개의 완료를 해제했습니다.", count):tr("{0}개를 완료했습니다. Ctrl+K를 다시 누르면 완료를 해제합니다.", count));}}).catch(()=>{});
  };
  const moveSelected=async(id:string)=>{if(!moveIds)return;try{await mutate(current=>moveSelection(current,moveIds,id));setMoveIds(null);setSelected(null);setDetailId(null);inform(tr("선택한 할 일을 이동했습니다."));}catch{}};
  const categoryMatches=query.trim()&&!query.trim().startsWith('#')?active(data.categories).filter(c=>c.name.toLocaleLowerCase().includes(query.trim().replace(/^#/,'').toLocaleLowerCase())):[];
  const activeCategoryResult=categoryMatches[Math.min(categoryResultIndex,Math.max(0,categoryMatches.length-1))];
  useEffect(()=>{if(searchOpen&&activeCategoryResult)document.getElementById('search-category-'+activeCategoryResult.id)?.scrollIntoView({block:'nearest'});},[searchOpen,activeCategoryResult?.id]);
  const updateData=(next:Snapshot)=>{dataRef.current=next;setData(next);};
  const inform=useCallback((message:string)=>setToast(message),[]);
  const addAttachment=useCallback((taskId:string,file:File,data:string)=>{const item:Attachment={id:crypto.randomUUID(),taskId,name:file.name||tr("붙여넣은 파일"),mime:file.type||'application/octet-stream',size:file.size,createdAt:new Date().toISOString(),data};const next=[...loadAttachments(),item];saveAttachments(next);setAttachments(next);inform(tr("첨부파일을 추가했습니다."));},[inform]);
  const deleteAttachment=useCallback((id:string)=>{const next=loadAttachments().filter(a=>a.id!==id);saveAttachments(next);setAttachments(next);inform(tr("첨부파일을 삭제했습니다."));},[inform]);
  const refreshSync=useCallback(async()=>{try{setSyncStatus(await syncEngine.getStatus());}catch(e){inform(String(e));}},[inform]);
  const sync=useCallback(async()=>{
    try{setSyncStatus(await syncEngine.syncOnce());const refresh=queue.current.then(async()=>{updateData(await bridge<Snapshot>('snapshot'));});queue.current=refresh.catch(()=>{});await refresh;}
    catch(e){await refreshSync();}
  },[refreshSync]);
  const mutate=useCallback((changes:Change[]|((current:Snapshot)=>Change[]),recordHistory=true)=>{
    setSaving(n=>n+1);
    let writeStarted=false;
    const work=queue.current.then(async()=>{
      const requested=typeof changes==='function'?changes(dataRef.current):changes;
      const prepared=normalizeStudyChanges(dataRef.current,requested).map(change=>change.entity==='categories'?{...change,value:autoColorProject(change.value as Category)}:change);
      const entries=withProjectHistory(dataRef.current,withRecoveryHistory(dataRef.current,prepared));
      if(entries.length){const historyLabel=describeOperation(dataRef.current,entries);const clientCommandId=crypto.randomUUID();const args={changes:isMacHost?entries:mutationBaselines(dataRef.current,entries),...(!isMacHost?{clientCommandId,...(historyLabel?{historyLabel}:{}),recordHistory:recordHistory&&!!historyLabel}: {})};writeStarted=true;try{updateData(isMacHost?await bridge<Snapshot>('mutation',args):await commandClient.current!.execute<Snapshot>('mutation',args));}finally{setUncertainCommand(!!commandClient.current?.pending);}}
    });
    queue.current=work.then(()=>{writeError.current=false;}).catch(e=>{if(writeStarted)writeError.current=true;inform(e instanceof Error?e.message:String(e));}).finally(()=>{setSaving(n=>n-1);void refreshSync();});
    return work;
  },[inform,refreshSync]);
  useEffect(()=>{if(loading||uncertainCommand||!planProjectFamilyColors(dataRef.current).length)return;void mutate(current=>planProjectFamilyColors(current),false).catch(()=>{});},[storedData.categories,loading,uncertainCommand,mutate]);
  const studySyncIssue=useStudyExchange(canLinkStudy&&!loading,storedData,mutate);
  const patchTask=useCallback((id:string,patch:Partial<Task>,expectedNotes?:string,expectedOrganization?:{categoryId:string;sectionId:string|null})=>{
    if(isStudySlot(id))return mutate(current=>patchStudySlot(current,id,patch,expectedNotes,expectedOrganization));
    let before:Task|undefined,after:Task|undefined;
    return mutate(current=>{
      const item=current.tasks.find(t=>t.id===id);if(!item)return [];
      const next={...item,...patch,...(patch.scheduledDate===null?{scheduledStartMinute:null,scheduledEndMinute:null}:{}),updatedAt:new Date().toISOString()};
      if(item.ddayEnabled!==next.ddayEnabled){before=item;after=next;}
      return [{entity:'tasks',value:next,...(expectedNotes!==undefined||expectedOrganization?{before:{...item,...expectedOrganization,notes:expectedNotes??item.notes}}:{})}];
    }).then(()=>{if(before&&after)completionHistory.current.recordDday(before,after);});
  },[mutate]);
  useEffect(()=>{
    (async()=>{if(commandClient.current?.pending){await commandClient.current.resume<Snapshot>();setUncertainCommand(false);}return bridge<Snapshot>('snapshot');})().then(next=>{updateData(next);setLoading(false);void refreshSync();void sync();}).catch(e=>{setFatal(e.message);setLoading(false);});
    const timer=setInterval(()=>{
      setToday(dateKey());
      if (!document.hidden && navigator.onLine) void sync();
    },30000);
    const resumed=()=>{setToday(dateKey());void sync();};window.addEventListener('online',resumed);window.addEventListener('focus',resumed);
    return()=>{clearInterval(timer);window.removeEventListener('online',resumed);window.removeEventListener('focus',resumed);};
  },[refreshSync,sync]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),5500);return()=>clearTimeout(timer);},[toast]);
  useEffect(()=>{const close=()=>{(document.activeElement as HTMLElement)?.blur();void closeInline.current().then(async inlineSaved=>{await Promise.all([queue.current,flushThemeSettings(),flushCompletionDisplaySettings(),flushGoogleCalendarSettings(),flushLanguageSettings()]);await bridge('app.closeReady',{saved:inlineSaved&&!writeError.current});}).catch(()=>bridge('app.closeReady',{saved:false}));};window.addEventListener('slate-closing',close);return()=>window.removeEventListener('slate-closing',close);},[]);
  useEffect(()=>{if(saving||syncStatus?.busy||!syncStatus?.authenticated||!syncStatus.pendingCount||syncStatus.lastError)return;const timer=setTimeout(()=>void sync(),900);return()=>clearTimeout(timer);},[saving,syncStatus?.busy,syncStatus?.authenticated,syncStatus?.pendingCount,syncStatus?.lastError,sync]);
  useEffect(()=>{if(searchOpen)searchRef.current?.focus();},[searchOpen]);
  useEffect(()=>{document.querySelector('.content-scroll')?.scrollTo({top:0});},[view]);
  const navigate=(next:View)=>{setCalendarReturn(null);setCalendarForward(null);setListFilter(null);setView(next);setSelected(null);setSelectedSection(null);setDetailId(null);setDraft(null);setInlineEdit(null);setTimeDraft(false);setCategoryMenu(null);setSectionMenu(null);setDdayMenu(null);setRemoveDdayId(null);setQuery('');setSearchOpen(false);};
  const changeInboxTab=(next:InboxTab)=>{if(draft)return;void closeInline.current().then(saved=>{if(!saved)return;setInboxTab(next);setSelected(null);setSelectedSection(null);setDetailId(null);});};
  const assignInboxSelection=(id:string)=>{if(!selectedIds.length||saving||draft||inlineEdit)return;const ids=[...selectedIds];void mutate(current=>dropTasks(current,ids,id,null)).then(()=>{setSelected(null);setDetailId(null);inform(tr("선택한 할 일을 이동했습니다."));}).catch(()=>{});};
  const changeCategoryOrder=(plan:(rows:Category[])=>Change[])=>mutate(current=>plan(regularData(current).categories)).then(()=>setCategoryOrderMode('manual'));
  const moveSidebarCategory=(id:string,direction:-1|1)=>{setCategoryMenu(null);void changeCategoryOrder(rows=>moveCategory(rows,id,direction,categoryOrderMode)).catch(()=>{});};
  const resetSidebarCategories=()=>{setCategoryMenu(null);setCategoryOrderMode('name');};
  const dropTarget=(targetCategory:string,targetSection:string|null)=>({
    onDragOver:(e:React.DragEvent<HTMLElement>)=>{if(!draggingTasks.current.length)return;e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';e.currentTarget.classList.add('task-drop-target');},
    onDragLeave:(e:React.DragEvent<HTMLElement>)=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))e.currentTarget.classList.remove('task-drop-target');},
    onDrop:(e:React.DragEvent<HTMLElement>)=>{if(!draggingTasks.current.length)return;e.preventDefault();e.stopPropagation();const ids=[...draggingTasks.current];endTaskDrag();void mutate(current=>dropTasks(current,ids,targetCategory,targetSection)).then(()=>{if(inboxTriage){setSelected(null);setSelectedSection(null);setDetailId(null);}else{navigate(targetCategory==='inbox'?'inbox':`category:${targetCategory}`);if(targetSection){expandSection(targetSection);setSelectedSection(targetSection);setSectionJump({id:targetSection});}else setSelected(ids[0]??null);}inform(tr("선택한 할 일을 이동했습니다."));}).catch(()=>{});}
  });
  const moveWholeSection=async(categoryId:string)=>{
    if(!movingSection||sectionMoveBusy.current)return;sectionMoveBusy.current=true;const id=movingSection;
    try{await mutate(current=>moveSectionToCategory(current,id,categoryId));setMovingSection(null);navigate(categoryId==='inbox'?'inbox':`category:${categoryId}`);expandSection(id);setSelectedSection(id);setSectionJump({id});inform(tr("섹션과 안의 할 일을 함께 이동했습니다."));}catch{}finally{sectionMoveBusy.current=false;}
  };
  const openTaskDetail=(id:string,preserveDraft=false)=>{if(!dataRef.current.tasks.some(item=>item.id===id)&&!studySlots.has(id))return;if(!preserveDraft){setDraft(null);setTimeDraft(false);}setInlineEdit(null);setSelected(id);setSelectedSection(null);setDetailId(id);};
  const openTaskRowDetail=(id:string)=>{void closeInline.current().then(saved=>{if(!saved)return;setDdayMenu(null);openTaskDetail(id,true);});};
  const beginInline=(item:Task)=>{if(view==='calendar'||view==='timetable'||view==='study'){openTaskDetail(item.id);return;}if(item.deletedAt||view==='trash'){setDetailId(item.id);return;}setDraft(null);setTimeDraft(false);setDetailId(null);setSelected(item.id);setSelectedSection(null);setInlineEdit({id:item.id,value:editableTaskTitle(item.title)});};
  const saveInline=async(toggleCompletion=false):Promise<boolean>=>{
    if(!inlineEdit)return true;if(toggleCompletion){const latest=dataRef.current.tasks.find(t=>t.id===inlineEdit.id);if(latest&&!latest.completedAt&&parseTaskNotes(latest.notes).subtasks.some(s=>!s.completed)){const id=latest.id;const saved=await saveInline(false);if(saved)setCompletionPrompt([id]);return saved;}}if(inlineSubmission.current){if(toggleCompletion)return false;await queue.current;return !writeError.current;}
    inlineSubmission.current=true;const editing=inlineEdit;let edited:Task|null=null;
    try{await mutate(current=>{const result=prepareQuickTaskEdit(current,editing.id,editing.value,today);edited=result.task;
      if(!toggleCompletion)return result.changes;
      let completedAt:string|null=null;if(!result.task.completedAt){lastCompletionTime.current=Math.max(Date.now(),lastCompletionTime.current+1);completedAt=new Date(lastCompletionTime.current).toISOString();}
      edited={...result.task,completedAt};const changed=edited;
      return result.changes.map(change=>change.entity==='tasks'&&change.value.id===editing.id?{...change,value:changed}:change);
    });setInlineEdit(null);
      if(edited){const item=edited as Task;if(toggleCompletion){if(item.completedAt)completionHistory.current.record(item.id,item.completedAt);inform(item.completedAt?tr("완료했습니다. Ctrl+Z로 되돌릴 수 있어요."):tr("완료를 취소했습니다."));}
        else if(!visibleTasks(dataRef.current,view,today,view==='timetable'?timeTableDay:calendarDay,query,completionDisplay).some(t=>t.id===item.id))navigate(item.categoryId==='inbox'?'inbox':`category:${item.categoryId}`);setSelected(item.id);}return true;
    }catch{return false;}finally{inlineSubmission.current=false;}
  };
  closeInline.current=saveInline;
  const requestDeleteCategory=(id:string)=>{setCategoryMenu(null);if(id!=='inbox')setDeleteCategoryId(id);};
  const deleteCategory=async()=>{const id=deleteCategoryId;if(!id||id==='inbox')return;try{await mutate(current=>tombstone(current,'categories',id));setDeleteCategoryId(null);if(view===`category:${id}`)navigate('inbox');inform(tr("카테고리를 휴지통에 보관했습니다. 카테고리 전체를 복원할 수 있어요."));}catch{}};
  const restoreContainer=(entity:'categories'|'sections',id:string)=>{void mutate(current=>restoreGroup(current,entity,id)).then(()=>inform(tr("원래 분류와 순서로 복원했습니다."))).catch(()=>{});};
  const toggleDday=(id:string)=>{let before:Task|undefined,after:Task|undefined;void mutate(current=>{const item=current.tasks.find(task=>task.id===id&&!task.deletedAt);if(!item)return [];before=item;after={...item,...ddayTogglePatch(item,today),updatedAt:new Date().toISOString()};return [{entity:'tasks',value:after}];}).then(()=>{if(before&&after){completionHistory.current.recordDday(before,after);inform(after.ddayEnabled?tr("D-Day에 등록했습니다. 날짜는 $30 또는 $YYYYMMDD로 바꿀 수 있어요."):tr("D-Day 등록을 해제했습니다."));}}).catch(()=>{});};
  const focusDday=(id:string)=>requestAnimationFrame(()=>document.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(id)}"]`)?.focus());
  const closeDdayMenu=()=>{if(ddayMenu)focusDday(ddayMenu.id);setDdayMenu(null);};
  const openDdayMenu=(id:string,x:number,y:number)=>{setSelected(id);setSelectedSection(null);setDdayMenu({id,x,y});};
  const openDdayDetail=(id:string)=>{setDdayMenu(null);openTaskDetail(id);};
  const requestDdayRemoval=(id:string)=>{setDdayMenu(null);setDdayRemovalError('');setRemoveDdayId(id);};
  const cancelDdayRemoval=()=>{if(ddayRemovalPending.current)return;if(removeDdayId)focusDday(removeDdayId);setRemoveDdayId(null);setDdayRemovalError('');};
  const removeDday=async()=>{
    if(!removeDdayId||ddayRemovalPending.current)return;const id=removeDdayId;ddayRemovalPending.current=true;setDdayRemovalBusy(true);setDdayRemovalError('');
    let plan:DdayRemovalPlan|null=null;
    try{await mutate(current=>{plan=planDdayRemoval(current,id);return plan?.changes??[];});
      const saved=plan as DdayRemovalPlan|null;if(saved)completionHistory.current.recordDday(saved.before,saved.after);
      setRemoveDdayId(null);setDetailId(null);setSelected(null);
      inform(saved?tr('D-Day에서 제외했습니다. {0}로 되돌릴 수 있어요.',isMacHost?'⌘Z':'Ctrl+Z'):tr('이미 D-Day에서 제외된 항목입니다.'));
    }catch(error){setDdayRemovalError(String(error));}finally{ddayRemovalPending.current=false;setDdayRemovalBusy(false);}
  };
  useEffect(()=>{if(ddayMenu&&(view!=='dday'||!data.tasks.some(item=>item.id===ddayMenu.id&&item.ddayEnabled&&!item.deletedAt)))setDdayMenu(null);if(removeDdayId&&!ddayRemovalPending.current&&(view!=='dday'||!data.tasks.some(item=>item.id===removeDdayId&&item.ddayEnabled&&!item.deletedAt)))setRemoveDdayId(null);},[view,data.tasks,ddayMenu,removeDdayId]);
  const openGoogleEvent=(event:TimeTableExternalEvent)=>bridge<void>('shell.openUrl',{url:googleEventUrl(event as GoogleDayEvent)});

  const changeTimeTableScope=(scope:TimetableScope)=>{setTimeTableScope(scope);setSelected(null);setDetailId(null);setTimeTableReveal(null);try{localStorage.setItem(timetableScopeKey,scope);return '';}catch{return tr('시간표 보기 설정을 저장하지 못했습니다. 다음 실행에는 전체가 표시됩니다.');}};
  const cancelDraft=()=>{if(draftSubmission.current)return;setDraft(null);setTimeDraft(false);};
  const beginTimeTask=(start:number,end:number)=>{setInlineEdit(null);setDetailId(null);setDraft({categoryId:timetableCreationCategory(workspaceData(regularData(dataRef.current)).categories,timeTableScope),sectionId:null,title:'',scheduledDate:timeTableDay,scheduledStartMinute:start,scheduledEndMinute:end});setTimeDraft(true);};
  const applyDayPlan=(request:DayPlanRequest,preview:DayPlan)=>mutate(current=>{
    const calendar=liveDayCalendar.current;
    if(request.day!==dateKey()||calendar.day!==request.day)throw Error('날짜가 바뀌었습니다. 오늘 일정을 다시 열어 주세요.');
    if(!calendar.ready)throw Error('오늘 캘린더를 확인하는 중…');
    const visible=workspaceData(regularData(showConflictCopies?current:hideSyncConflictCopies(current)));
    const all=timetablePlanRows(current,visible);
    const candidates=dayPlanCandidates(scopedTimetableTasks(all,visible.categories,timeTableScope),request.day);
    const now=nextPlanningMinute();
    if(!validTimeRange(Math.max(request.start,now),request.end))throw Error('현재 시각 이후로 배치할 시간 범위를 정하세요.');
    const next=remainingDayPlan(all,candidates,calendar.events,request,now);
    if(JSON.stringify(next.placements)!==JSON.stringify(preview.placements)
      ||JSON.stringify(next.overflow)!==JSON.stringify(preview.overflow)){
      throw Error('남은 시간이나 일정이 바뀌었습니다. 새 배치 결과를 확인해 주세요.');
    }
    return dayPlanChanges(current,request.day,next.placements);
  }).then(()=>inform(tr('오늘 일정이 시간표에 반영되었습니다.')));
  const placeCarryOver=(ids:string[],scope:TimetableScope)=>{if(carryPlacement.current)return carryPlacement.current;const date=dateKey();let count=0;const work=mutate(current=>{const data=workspaceData(regularData(current));
    const projected=studyProjections(current,data.tasks);
    const tasks=scopedTimetableTasks([...data.tasks,...[...projected.values()].map(item=>item.task)],data.categories,scope);
    const changes=planCarryOverToToday({...data,tasks},ids,date);
    count=changes.length;
    const working={...current,tasks:[...current.tasks]};
    const updates=new Map<string,Change>();
    for(const change of changes){
      const edits=isStudySlot(change.value.id)?patchStudySlot(working,change.value.id,{scheduledDate:date}):[change];
      for(const edit of edits){
        updates.set(edit.value.id,edit);
        const index=working.tasks.findIndex(task=>task.id===edit.value.id);
        if(index>=0)working.tasks[index]=edit.value as Task;
      }
    }
    return [...updates.values()];}).then(()=>({date,count})).finally(()=>{carryPlacement.current=null;});carryPlacement.current=work;return work;};
  const showStudyPlans=(fromTimetable=false)=>{
    setStudyPlanStart(fromTimetable?{date:timeTableDay,categoryId:timetableCreationCategory(data.categories,timeTableScope)}:{date:dateKey(),categoryId:'inbox'});
    navigate('study');
  };
  const closeStudyPlan=()=>{setStudyPlanOpen(false);setLegacyStudyDialog(false);setAppendStudy(null);};
  const saveExamPlan=async(preview:ExamPreview)=>{
    await mutate(current=>examChanges(current,preview));
    inform(tr('공부 할 일을 저장했습니다.'));
  };
  const openStudyMaterial=(id:string)=>void bridge('study.openMaterial',{material:id}).catch(error=>inform(error.message));
  const toggleStudySubtask=(task:Task,id:string)=>{
    const current=parseTaskNotes(task.notes);
    const notes=formatTaskNotes({...current,subtasks:current.subtasks.map(item=>item.id===id?setSubtaskCompleted(item,!item.completed):item)});
    void patchTask(task.id,{notes},task.notes).catch(()=>{});
  };
  const studyActions={onToggleSubtask:toggleStudySubtask,materialFor:canLinkStudy?(id:string)=>detailsByStudyTask.get(id)?.material:undefined,onOpenMaterial:openStudyMaterial};
  const saveStudyPlan=async(sessions:StudySession[])=>{
    await mutate(current=>studyPlanChanges(current,sessions,{session:studySessionTitle,exam:name=>tr('{0} 시험',name)}));
    inform(tr('공부 회차 {0}개를 저장했습니다.',sessions.length));
  };
  const beginTask=useCallback(()=>{ if(view==='dday'&&draft)return;setQuery(''); setSearchOpen(false);setInlineEdit(null);setTimeDraft(false);
    if(view==='dday'){setDdayMenu(null);setSelected(null);setSelectedSection(null);setDetailId(null);setDraft({...ddayCreationContext(dataRef.current.categories,effectiveDdayGroup,today),title:''});return;}
    if(view==='study'){setDetailId(null);setStudyPlanOpen(true);return;}
    if(view==='timetable'){const now=new Date(),start=Math.min(1410,Math.floor((now.getHours()*60+now.getMinutes())/15)*15);beginTimeTask(start,start+30);return;}
    if(inboxTriage){setDraft({categoryId:'inbox',sectionId:null,title:''});setDetailId(null);return;}
    if(view==='trash'||view==='completed'||view==='recovery'){navigate('inbox');setDraft({categoryId:'inbox',sectionId:null,title:''});return;}
    const current=dataRef.current.tasks.find(t=>t.id===selected&&!t.deletedAt);
    const targetSection=current?current.sectionId:selectedSection;if(targetSection)expandSection(targetSection);
    setDraft({categoryId:current?.categoryId??categoryId,sectionId:current?current.sectionId:selectedSection??null,afterId:current?.id,title:'',scheduledDate:view==='today'?today:view==='calendar'?calendarDay:null,deadlineDate:null,ddayEnabled:false});
    setDetailId(null);
  },[view,selected,categoryId,selectedSection,today,calendarDay,timeTableDay,timeTableScope,effectiveDdayGroup,draft,inboxTriage]);
  const submitDraft=async()=>{
    if(draftSubmission.current||!draft?.title.trim())return;
    if(view==='dday'){const error=ddayCreationError(draft.title,draft.deadlineDate??'',workspaceData(regularData(dataRef.current)).categories,today,draft.categoryId);if(error){inform(tr(error));return;}}
    draftSubmission.current=true;
    let created:Task|null=null;const context=draft,isTimeBlock=timeDraft,pendingGroup=timeDraft&&draft.newSectionName&&timeBlockProjectMatches(draft.newSectionProject,draft.title,draft.categoryId,workspaceData(regularData(dataRef.current)).categories,today)?draft.newSectionName:null;
    try{await mutate(current=>{
      if(view==='dday'){const error=ddayCreationError(context.title,context.deadlineDate??'',workspaceData(regularData(current)).categories,today,context.categoryId);if(error)throw Error(tr(error));}
      const result=pendingGroup?prepareTimeBlockWithGroup(current,context,context.title,pendingGroup,today):prepareQuickTask(current,context,context.title,today);
      if(isTimeBlock){const live=workspaceData(regularData(current));if(!live.categories.some(c=>c.id===result.task.categoryId&&!c.deletedAt)&&!result.changes.some(c=>c.entity==='categories'&&c.value.id===result.task.categoryId))throw Error(tr('프로젝트를 찾을 수 없습니다.'));}
      created=result.task;return result.changes;
    });setDraft(null);setTimeDraft(false);if(created){const added=created as Task;
      if(isTimeBlock&&added.scheduledDate){
        setTimeTableDay(added.scheduledDate);
        const live=workspaceData(regularData(dataRef.current)),shown=scopedTimetableTasks([added],live.categories,timeTableScope).length>0;
        setSelected(shown?added.id:null);setSelectedSection(null);
        if(shown)setTimeTableReveal({id:added.id,date:added.scheduledDate});
        else inform(tr('시간 블록을 저장했습니다. 선택한 프로젝트는 현재 보기에서 숨겨져 있으며, 전체에서 확인할 수 있습니다.'));
        return;
      }
      if(view==='map')setMapReveal(added.id);
      if(view==='dday'){if(effectiveDdayGroup!=='all')setDdayGroup(added.categoryId);if(ddayDisplay==='calendar'&&added.deadlineDate)setDdayCalendarMonth(added.deadlineDate.slice(0,7));}const inView=visibleTasks(dataRef.current,view,today,view==='timetable'?timeTableDay:calendarDay).some(t=>t.id===added.id);if(!inView)navigate(added.categoryId==='inbox'?'inbox':`category:${added.categoryId}`);setSelected(added.id);setSelectedSection(null);}}catch{}finally{draftSubmission.current=false;}
  };
  const toggle=(item:Task)=>{
    if(isStudySlot(item.id))return patchTask(item.id,{completedAt:item.completedAt?null:new Date().toISOString()}).catch(()=>{});
    const current=dataRef.current.tasks.find(t=>t.id===item.id&&!t.deletedAt);if(current&&!current.completedAt&&parseTaskNotes(current.notes).subtasks.some(s=>!s.completed)){setCompletionPrompt([item.id]);return;}
    let completedAt:string|null=null,changed=false;
    return mutate(current=>{
      const latest=current.tasks.find(t=>t.id===item.id&&!t.deletedAt);if(!latest)return [];
      if(!latest.completedAt){lastCompletionTime.current=Math.max(Date.now(),lastCompletionTime.current+1);completedAt=new Date(lastCompletionTime.current).toISOString();}
      changed=true;return [{entity:'tasks',value:{...latest,completedAt,updatedAt:new Date().toISOString()}}];
    }).then(()=>{
      if(!changed)return;
      if(completedAt){completionHistory.current.record(item.id,completedAt);if(completionDisplay==='hide')setDetailId(current=>current===item.id?null:current);}
      inform(completedAt?tr("완료했습니다. Ctrl+Z로 되돌릴 수 있어요."):tr("완료를 취소했습니다."));
    }).catch(()=>{});
  };
  const applyOperation=async(direction:'undo'|'redo',id?:string)=>{
    setSaving(n=>n+1);const work=queue.current.then(async()=>{try{updateData(await commandClient.current!.execute<Snapshot>('operations.'+direction,{...(id?{id}:{}),clientCommandId:crypto.randomUUID()}));}finally{setUncertainCommand(!!commandClient.current?.pending);}});
    queue.current=work.then(()=>{writeError.current=false;}).catch(e=>{writeError.current=true;inform(e instanceof Error?e.message:String(e));}).finally(()=>{setSaving(n=>n-1);void refreshSync();});
    await work;const latest=workspaceData(regularData(dataRef.current));if(selected&&!latest.tasks.some(t=>t.id===selected&&!t.deletedAt))setSelected(null);if(detailId&&!latest.tasks.some(t=>t.id===detailId&&!t.deletedAt))setDetailId(null);if(listFilter&&!latest.sections.some(s=>s.id===listFilter&&!s.deletedAt))setListFilter(null);if(view.startsWith('category:')&&!latest.categories.some(c=>c.id===view.slice(9)&&!c.deletedAt))navigate('inbox');requestAnimationFrame(()=>{if(!document.querySelector('[role=dialog]'))document.querySelector<HTMLElement>('.nav-item.active')?.focus({preventScroll:true});});inform(tr(direction==='undo'?'변경을 실행 취소했습니다.':'변경을 재실행했습니다.'));
  };
  const finishParentCompletion=async(includeSubtasks:boolean)=>{
    const ids=completionPrompt;if(!ids)return;await mutate(current=>{const now=new Date().toISOString();return current.tasks.filter(t=>ids.includes(t.id)&&!t.deletedAt&&!t.completedAt).map(t=>{const notes=parseTaskNotes(t.notes);return {entity:'tasks' as const,value:{...t,completedAt:now,notes:includeSubtasks?formatTaskNotes({...notes,subtasks:notes.subtasks.map(s=>({...s,completed:true}))}):t.notes,updatedAt:now}};});});setCompletionPrompt(null);inform(tr('완료했습니다. Ctrl+Z로 되돌릴 수 있어요.'));
  };
  const undoCompletion=()=>{
    if(!isMacHost){void applyOperation('undo').catch(()=>{});return;}
    let entry:CompletionEntry|null=null;
    void mutate(current=>{const plan=completionHistory.current.planUndo(current);entry=plan?.entry??null;return plan?.changes??[];}).then(()=>{
      if(!entry){inform(tr("이번 실행에서 되돌릴 완료·삭제·D-Day 작업이 없어요."));return;}
      const restored=entry as CompletionEntry;completionHistory.current.commitUndo(restored);
      const task=dataRef.current.tasks.find(t=>t.id===restored.taskId);
      if(task){if(task.sectionId)expandSection(task.sectionId);if(!visibleTasks(dataRef.current,view,today,view==='timetable'?timeTableDay:calendarDay,query,completionDisplay).some(t=>t.id===task.id))navigate(task.completedAt?'completed':task.categoryId==='inbox'?'inbox':`category:${task.categoryId}`);}
      setSelected(restored.taskId);setSelectedSection(null);setDetailId(null);inform(restored.dday?tr("D-Day 변경을 되돌렸습니다."):restored.deleted?tr("삭제한 할 일을 복원했습니다."):tr("최근 완료한 할 일을 되돌렸습니다."));
    }).catch(()=>{});
  };
  const trashIds=(ids:string[])=>{
    let entries:{id:string;at:string}[]=[];
    void mutate(current=>{const now=new Date().toISOString();const rows=current.tasks.filter(t=>ids.includes(t.id)&&!t.deletedAt);entries=rows.map(t=>({id:t.id,at:now}));return rows.map(t=>({entity:'tasks' as const,value:{...t,deletedAt:now,updatedAt:now}}));})
      .then(()=>{completionHistory.current.recordDeletion(entries);setSelected(null);setDetailId(null);if(entries.length)inform(tr("휴지통으로 이동했습니다. Ctrl+Z로 삭제를 되돌릴 수 있어요."));}).catch(()=>{});
  };
  const trash=(item:Task)=>trashIds([item.id]);
  const restoreRecovery=(item:RecoveryItem)=>{void mutate(current=>planRecovery(current,item)).then(()=>inform(tr('복구함에서 복원했습니다.'))).catch(()=>{});};
  const createName=async()=>{
    if(!named?.name.trim())return;
    try{const siblings=named.kind==='category'?regularData(dataRef.current).categories:dataRef.current.sections.filter(s=>s.categoryId===(named.categoryId??categoryId));validateOrganizationName(named.name,siblings,named.id);}catch(e){inform((e as Error).message);return;}
    try{let targetId=named.id;await mutate(current=>{
      const validName=validateOrganizationName(named.name,named.kind==='category'?regularData(current).categories:current.sections.filter(row=>row.categoryId===(named.categoryId??categoryId)),named.id);
      if(named.id){const entity=named.kind==='category'?'categories':'sections',row=current[entity].find(c=>c.id===named.id);return row?[{entity,value:{...row,name:validName,updatedAt:new Date().toISOString()}}]:[];}
      const row=named.kind==='category'?createCategory(current,validName):createSection(current,named.categoryId??categoryId,validName);targetId=row.id;return [{entity:named.kind==='category'?'categories':'sections',value:row}];
    });setNamed(null);if(named.kind==='category')navigate(`category:${targetId}`);else {if(named.categoryId&&named.categoryId!==categoryId)navigate(`category:${named.categoryId}`);setSelected(null);setSelectedSection(targetId??null);}}catch{}
  };
  const renameProjectInline=async(id:string,name:string,expected:string)=>{await mutate(current=>{
    const row=current.categories.find(category=>category.id===id&&!category.deletedAt);
    if(!row||row.name!==expected)throw Error(tr('프로젝트 이름이 다른 곳에서 변경되었습니다. 다시 열어 주세요.'));
    const valid=validateOrganizationName(name,regularData(current).categories,id);
    return valid===row.name?[]:[{entity:'categories',value:{...row,name:valid,updatedAt:new Date().toISOString()}}];
  });};
  const changeProjectLegacy=async(id:string,legacy:boolean)=>{await mutate(current=>setProjectLegacy(current,id,legacy));setCategoryMenu(null);if(legacy&&view===`category:${id}`)navigate('timetable');inform(tr(legacy?'프로젝트를 레거시로 보관했습니다.':'프로젝트를 복원했습니다.'));};
  useEffect(()=>{if(!loading&&view.startsWith('category:')&&!data.categories.some(row=>row.id===view.slice(9)&&!row.deletedAt))navigate('timetable');},[loading,storedData.categories,view]);
  const historyBlocked=activityArea!==null||!!(datePicker||projectColorId||organizationOpen||sectionMenu||operationsOpen||completionPrompt||tagLibrary||settings||named||categorySearch||movingSection||moveIds||deleteCategoryId||categoryMenu||ddayMenu||removeDdayId||timeDraft||draft);
  const navigateCalendarHistory=(direction:'back'|'forward')=>{
    if(historyBlocked||historyPending.current)return;
    const back=direction==='back'&&view==='timetable'?calendarReturn:null;
    const forward=direction==='forward'&&view==='calendar'?calendarForward:null;
    if(!back&&!forward)return;
    historyPending.current=true;
    void saveInline().then(saved=>{if(!saved)return;
      if(back){navigate('calendar');setMonth(back.month);setCalendarDay(back.day);setCalendarForward({...back,timeDay:timeTableDay});}
      else if(forward){navigate('timetable');setTimeTableDay(forward.timeDay);setCalendarReturn({month:forward.month,day:forward.day});}
    }).finally(()=>{historyPending.current=false;});
  };
  const returnToCalendar=()=>navigateCalendarHistory('back');
  useEffect(()=>{
    const side=(e:MouseEvent)=>{if(e.button!==3&&e.button!==4)return;e.preventDefault();e.stopPropagation();if(e.type==='mouseup')navigateCalendarHistory(e.button===3?'back':'forward');};
    window.addEventListener('mousedown',side,true);window.addEventListener('mouseup',side,true);window.addEventListener('auxclick',side,true);
    return()=>{window.removeEventListener('mousedown',side,true);window.removeEventListener('mouseup',side,true);window.removeEventListener('auxclick',side,true);};
  });
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.isComposing||e.keyCode===229)return;
      if(tagLibrary||datePicker)return;
      if(isSettingsShortcut(e)&&!removeDdayId&&!ddayMenu){e.preventDefault();openSettings();return;}
      const resetZoom=e.shiftKey&&(e.key==='0'||e.code==='Digit0'||e.code==='Numpad0');
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&(resetZoom||['+','=','-'].includes(e.key))){
        e.preventDefault();const step=resetZoom?0:e.key==='-'?-1:1;
        void bridge<number>('ui.zoom.step',{step}).then(factor=>inform(tr("화면 배율 {0}%", Math.round(factor*100)))).catch(e=>inform(String(e)));return;
      }
      const input=e.target instanceof HTMLElement&&!!e.target.closest('input,textarea,select,[contenteditable=true]');
      if(projectColorId||organizationOpen||operationsOpen||completionPrompt||sectionMenu)return;
      if(settings||historyProjectId||named||categorySearch||movingSection||moveIds||deleteCategoryId||categoryMenu||ddayMenu||removeDdayId||timeDraft){if(e.key==='Escape'){e.preventDefault();setSettings(false);setHistoryProjectId(null);setNamed(null);setCategorySearch(false);setMovingSection(null);setMoveIds(null);setCategoryMenu(null);setDeleteCategoryId(null);closeDdayMenu();cancelDdayRemoval();if(timeDraft&&!draftSubmission.current){setTimeDraft(false);setDraft(null);}}return;}
      if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&((e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key))||['BrowserBack','BrowserForward'].includes(e.key))){e.preventDefault();if(!e.repeat)navigateCalendarHistory(e.key==='ArrowLeft'||e.key==='BrowserBack'?'back':'forward');return;}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();setSearchOpen(true);searchRef.current?.focus();return;}
      if(e.key==='Escape'){if(view==='dday'&&draftSubmission.current){e.preventDefault();return;}setDraft(null);setInlineEdit(null);setDetailId(null);setSearchOpen(false);setQuery('');(document.activeElement as HTMLElement)?.blur();return;}
      if(isTodayTimeTableShortcut(e)){if((input&&e.target!==searchRef.current)||draft||inlineEdit||document.querySelector('[role="dialog"],.overlay'))return;e.preventDefault();if(!e.repeat){setToday(dateKey());setTimeTableDay(dateKey());setTimeTableNowRequest(true);navigate('timetable');}return;}
      if(input||draft||inlineEdit||document.querySelector('[role=dialog],.overlay')||(e.target instanceof HTMLElement&&e.target.closest('.subtasks [data-selecting],.checklist-heading,.checklist-grip')))return;
      if(isTaskDateShortcut(e,isMacHost)){
        if(historyBlocked||view==='trash'||loading||uncertainCommand||!selected)return;
        if(e.target instanceof Element&&e.target.closest('[contenteditable]:not([contenteditable="false"])'))return;
        const row=document.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(selected)}"]`);
        if(!row&&!keyboardShown.some(task=>task.id===selected))return;
        const item=studySlots.get(selected)?.task??data.tasks.find(task=>task.id===selected&&!task.deletedAt);if(!item)return;
        e.preventDefault();setDatePicker({id:item.id,title:item.title,date:item.scheduledDate,anchor:row});return;
      }
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.shiftKey&&(e.code==='KeyD'||e.key.toLowerCase()==='d')){e.preventDefault();if(!e.repeat&&(view!=='dday'||query))navigate('dday');return;}
      if(isProjectSidebarShortcut(e)){
        if(e.target instanceof Element&&e.target.closest('[contenteditable]:not([contenteditable="false"])'))return;
        e.preventDefault();if(!e.repeat)toggleProjectSidebar();return;
      }
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='z'){e.preventDefault();if(!e.repeat){if(e.shiftKey&&!isMacHost)void applyOperation('redo').catch(()=>{});else if(!e.shiftKey)undoCompletion();}return;}
      if(view==='routines'||view==='matrix'||view==='recovery')return;
      if(view==='map'&&!query){if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='n'){e.preventDefault();if(!e.repeat)document.querySelector<HTMLButtonElement>('.map-tools .primary')?.click();}return;}
      if(sectionView&&selectedSection&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
        e.preventDefault();setSelected(null);setDetailId(null);
        if(e.key==='ArrowRight')expandSection(selectedSection);
        else {userToggledSections.current.add(selectedSection);setCollapsedSections(current=>new Set(current).add(selectedSection));}
        return;
      }
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='s'){
        e.preventDefault();if(view==='trash'||e.repeat||!selectedIds.length)return;
        const ids=new Set(selectedIds),deadline=dateKey();
        void mutate(current=>current.tasks.filter(t=>ids.has(t.id)&&!t.deletedAt&&t.deadlineDate!==deadline).map(t=>({entity:'tasks' as const,value:{...t,deadlineDate:deadline,updatedAt:new Date().toISOString()}})))
          .then(()=>inform(tr("선택한 할 일의 마감일을 오늘로 설정했습니다."))).catch(()=>{});return;
      }
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key==='Backspace'){
        e.preventDefault();if(view==='trash'||e.repeat||!selectedIds.length)return;
        if(view==='dday'){requestDdayRemoval(selected??selectedIds[0]);return;}trashIds([...selectedIds]);return;
      }
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'&&!e.shiftKey){e.preventDefault();if(canCompleteTask(view)&&!e.repeat){const slot=selected?studySlots.get(selected):undefined;if(slot)void toggle(slot.task);else completeSelected();}return;}
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.shiftKey&&e.key.toLowerCase()==='m'){e.preventDefault();if(sectionView&&selectedSection){setDetailId(null);setMovingSection(selectedSection);}else if(view!=='trash'&&selectedIds.length){setDetailId(null);setMoveIds([...selectedIds]);}return;}
      if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='z'){e.preventDefault();if(!e.repeat)undoCompletion();return;}
      if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&['Enter',' ','Delete'].includes(e.key)&&e.target instanceof HTMLElement&&e.target.closest('button'))return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='n'){
        e.preventDefault();if(e.shiftKey){if(view==='inbox'||view.startsWith('category:'))setNamed({kind:'section',name:''});else inform(tr("섹션은 수집함 또는 카테고리에서 만들 수 있어요."));}else if(!e.repeat)beginTask();return;
      }
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
        e.preventDefault();
        if(view==='timetable'){inform(tr("시간 블록은 드래그하거나 선택 후 ↑ ↓ 키로 15분씩 옮기세요."));return;}
        if(!query&&(view==='inbox'||view.startsWith('category:'))&&(selectedSection||e.shiftKey)){
          const parent=dataRef.current.tasks.find(t=>t.id===selected)?.sectionId;
          const section=selectedSection??(e.shiftKey?parent:null);
          if(section)void mutate(current=>moveSection(current,section,e.key==='ArrowUp'?-1:1)).catch(()=>{});
          else inform(tr("이동할 섹션이나 할 일을 먼저 선택하세요."));
        }else if(e.shiftKey)inform(tr("섹션 전체 이동은 수집함 또는 카테고리에서 사용하세요."));
        else if(view==='trash')inform(tr("휴지통에서는 순서를 바꾸지 않습니다."));
        else if(selectedIds.length){
          const ids=[...selectedIds],visibleIds=new Set(keyboardShown.map(task=>task.id));
          let newlyManual:string[]=[],destinationSections:string[]=[];
          void mutate(current=>{
            const projected={...regularData(current),manualTaskGroups:manualGroupsRef.current};
            const currentVisible=!query&&(view==='inbox'||view.startsWith('category:'))?new Set(visibleTasks(projected,view,today,calendarDay,query,completionDisplay).filter(task=>(!listFilter||task.sectionId===listFilter)&&(!task.sectionId||!collapsedSectionsRef.current.has(task.sectionId))).map(task=>task.id)):visibleIds;
            const changes=moveTasksInView(projected,ids,e.key==='ArrowUp'?-1:1,view,today,calendarDay,query,completionDisplay,currentVisible,view.startsWith('category:')?listFilter??undefined:undefined);
            destinationSections=[...new Set(changes.flatMap(change=>{if(change.entity!=='tasks'||!ids.includes(change.value.id))return [];const next=change.value as Task,previous=current.tasks.find(task=>task.id===next.id);return next.sectionId&&next.sectionId!==previous?.sectionId?[next.sectionId]:[];}))];
            newlyManual=!query&&view.startsWith('category:')?[...new Set(changes.filter(change=>change.entity==='tasks').map(change=>taskGroupKey(change.value as Task)))].filter(group=>!manualGroupsRef.current.includes(group)):[];
            return changes;
          }).then(()=>{
            if(newlyManual.length){manualGroupsRef.current=[...new Set([...manualGroupsRef.current,...newlyManual])];setManualTaskGroups([...manualGroupsRef.current]);}
            destinationSections.forEach(expandSection);
            if(selected)requestAnimationFrame(()=>document.querySelector(`.task-row[data-task-id="${CSS.escape(selected)}"][aria-selected="true"]`)?.scrollIntoView({block:'nearest'}));
          }).catch(()=>{});
        }
        else inform(tr("이동할 할 일을 먼저 선택하세요."));return;
      }
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();
        if(e.shiftKey&&!e.altKey){
          const next=extendSelection(keyboardShown.map(t=>t.id),selected,selectionAnchor.current,e.key==='ArrowDown'?1:-1);
          selectionAnchor.current=next.anchor;setSelectedFocus(next.focus);setSelection(next.ids);setSelectedSection(null);setDetailId(null);(document.activeElement as HTMLElement)?.blur();return;
        }
        const entries:{id:string;kind:'task'|'section'}[]=[];
        if(!query&&(view==='inbox'||view.startsWith('category:'))){
          entries.push(...shown.filter(t=>!t.sectionId).map(t=>({id:t.id,kind:'task' as const})));
          for(const section of active(data.sections).filter(s=>s.categoryId===categoryId)){
            entries.push({id:section.id,kind:'section'});entries.push(...keyboardShown.filter(t=>t.sectionId===section.id).map(t=>({id:t.id,kind:'task' as const})));
          }
        }else entries.push(...shown.map(t=>({id:t.id,kind:'task' as const})));
        const index=entries.findIndex(item=>item.id===(selectedSection??selected));
        const next=index<0?(e.key==='ArrowDown'?0:entries.length-1):Math.max(0,Math.min(entries.length-1,index+(e.key==='ArrowDown'?1:-1)));
        const entry=entries[next];setSelected(entry?.kind==='task'?entry.id:null);setSelectedSection(entry?.kind==='section'?entry.id:null);setDetailId(null);(document.activeElement as HTMLElement)?.blur();return;
      }
      const item=(selected?studySlots.get(selected)?.task:undefined)??dataRef.current.tasks.find(t=>t.id===selected);if(!item)return;
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.code==='KeyD'||e.key.toLowerCase()==='d')){e.preventDefault();if(canUseTaskQuickActions(view)&&!e.repeat)toggleDday(item.id);return;}
      if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();if(!e.repeat)openTaskRowDetail(item.id);return;}
      if(e.key==='Enter'){e.preventDefault();if(e.ctrlKey||e.metaKey||(view==='dday'&&ddayDisplay==='calendar')){setInlineEdit(null);setDetailId(item.id);}else beginInline(item);}
      if(e.key===' '){e.preventDefault();if(canCompleteTask(view)&&!e.repeat)toggle(item);}
      if(e.key==='Delete'&&view!=='trash'){e.preventDefault();if(e.repeat)return;if(isStudySlot(item.id)){void patchTask(item.id,{scheduledDate:null}).catch(()=>{});return;}if(view==='dday')requestDdayRemoval(item.id);else trash(item);}
    };window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  });
  useEffect(()=>{if(selected)document.querySelector(`.task-row[data-task-id="${CSS.escape(selected)}"]`)?.scrollIntoView({block:'nearest'});},[selected]);
  useEffect(()=>{if(selectedSection)document.querySelector(`[data-section-id="${selectedSection}"]`)?.scrollIntoView({block:'nearest'});},[selectedSection,data.sections]);
  useEffect(()=>{if(selectedSection&&!data.sections.some(s=>s.id===selectedSection&&!s.deletedAt))setSelectedSection(null);},[selectedSection,data.sections]);
  useEffect(()=>{if(sectionJump){const heading=document.querySelector<HTMLElement>(`[data-section-id="${sectionJump.id}"]`);heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'});}},[sectionJump]);
  const navCount=(id:View)=>id==='calendar'||id==='timetable'||id==='routines'||id==='matrix'||id==='attachments'?0:visibleTasks(data,id,today).filter(t=>id==='completed'||id==='trash'||!t.completedAt).length;
  const title=query?tr("검색 결과"):view==='map'?tr('할 일 관계도'):view==='matrix'?tr('우선순위'):view.startsWith('category:')?(listFilter?data.sections.find(s=>s.id===listFilter)?.name:category?.name)??tr("카테고리"):view==='completed'?tr("완료한 일"):view==='trash'?tr("휴지통"):view==='recovery'?tr('복구함'):tr(NAV.find(n=>n.id===view)?.label??'');

  const openImportantDday=(item:Task)=>{void closeInline.current().then(saved=>{if(!saved)return;navigate('dday');setDdayGroup('all');setDdayRange(current=>({...current,mode:'all'}));if(item.deadlineDate)setDdayCalendarMonth(item.deadlineDate.slice(0,7));setSelected(item.id);setDetailId(item.id);});};
  const toggleImportant=(id:string)=>{void mutate(current=>{const item=current.tasks.find(task=>task.id===id&&!task.deletedAt&&!task.completedAt);if(!item)return [];const previous=taskPriorityValue(item);return setTaskPriority(current,id,{...previous,important:previous.important===true?null:true},{expected:previous,strict:true});}).catch(()=>{});};
  const searchTag=(tag:string)=>{navigate('inbox');setQuery('#'+tag);setSearchOpen(true);setSelected(null);setSelectedSection(null);setDetailId(null);};
  function taskRow(item:Task){
    if(inlineEdit?.id===item.id)return <div key={item.id} data-edit-task-id={item.id}><QuickTaskInput mode="edit" value={inlineEdit.value} onChange={value=>setInlineEdit({...inlineEdit,value})} onSubmit={()=>void saveInline()} onToggleComplete={()=>void saveInline(true)} onCancel={()=>{setInlineEdit(null);setSelected(item.id);}} categories={data.categories} knownTags={knownTaskTags(data.tasks)} today={today} saving={saving>0} context={item}/></div>;
    const day=dDay(item,today),cat=data.categories.find(c=>c.id===item.categoryId),notes=parseTaskNotes(item.notes),projectRow=!query&&(view==='inbox'||view.startsWith('category:')),parentSection=data.sections.find(s=>s.id===item.sectionId&&!s.deletedAt);
    return <div key={item.id} data-task-id={item.id} role="option" aria-selected={selectedIds.includes(item.id)} tabIndex={view==='dday'||view==='calendar'||view==='timetable'?0:-1} className={`task-row ${view==='dday'?'dday-task':''} ${selectedIds.includes(item.id)?'selected':''} ${item.completedAt?'done':''}`} draggable={view!=='trash'&&!draft&&!inlineEdit} onDragStart={e=>{if(view==='trash'||draft||inlineEdit){e.preventDefault();return;}const ids=selectedIds.includes(item.id)?keyboardShown.filter(t=>selectedIds.includes(t.id)).map(t=>t.id):[item.id];draggingTasks.current=ids;setDragging(true);if(!selectedIds.includes(item.id))setSelected(item.id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-slate-tasks',JSON.stringify(ids));}} onDragEnd={endTaskDrag} onClickCapture={e=>{if(!isMacContextClick(e))return;e.preventDefault();e.stopPropagation();openTaskRowDetail(item.id);}} onDoubleClickCapture={e=>{if(isMacContextClick(e)){e.preventDefault();e.stopPropagation();}}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();openTaskRowDetail(item.id);}} onKeyDown={e=>{const context=e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'),enter=(view==='calendar'||view==='timetable')&&e.target===e.currentTarget&&e.key==='Enter';if(!context&&!enter)return;e.preventDefault();e.stopPropagation();if(!e.repeat)openTaskRowDetail(item.id);}} onClick={e=>{if(view==='dday')e.currentTarget.focus();if(e.shiftKey){const anchor=selectionAnchor.current??selected??item.id;setSelection(selectRange(keyboardShown.map(t=>t.id),anchor,item.id));selectionAnchor.current=anchor;setSelectedFocus(item.id);setDetailId(null);}else if(e.metaKey||e.ctrlKey){const next=selection.includes(item.id)?selection.filter(id=>id!==item.id):[...selection,item.id];setSelection(next);setSelectedFocus(next.includes(item.id)?item.id:next.at(-1)??null);selectionAnchor.current=item.id;setDetailId(null);}else{setSelected(item.id);setDetailId(current=>current?item.id:null);}setSelectedSection(null);}} onDoubleClick={()=>beginInline(item)}>
      {view==='trash'?<button className="check-circle restore" title={tr("할 일 복원")} aria-label={tr("{0} 복원", item.title)} onClick={e=>{e.stopPropagation();void mutate(current=>restoreTask(current,item)).then(()=>inform(tr("복원했습니다."))).catch(()=>{});}}><Icon name="upcoming" size={16}/></button>:<button className="check-circle" aria-label={`${item.title} ${item.completedAt?tr("완료 취소"):tr("완료")}`} onClick={e=>{e.stopPropagation();setSelected(item.id);setSelectedSection(null);toggle(item);}}>{item.completedAt&&<Icon name="check" size={14}/>}</button>}
      {!item.completedAt&&view!=='trash'&&<button type="button" className={`task-important-star ${taskPriorityValue(item).important===true?'is-important':''}`} aria-label={tr(taskPriorityValue(item).important===true?'{0} 중요 표시 해제':'{0} 중요 표시',item.title)} aria-pressed={taskPriorityValue(item).important===true} title={tr(taskPriorityValue(item).important===true?'{0} 중요 표시 해제':'{0} 중요 표시',item.title)} onDoubleClick={event=>event.stopPropagation()} onClick={event=>{event.stopPropagation();toggleImportant(item.id);}}>★</button>}<div className="task-text"><span>{item.title}</span><TaskTags tags={notes.tags??[]} onSelect={searchTag}/>{!projectRow&&<small>{cat?.name}{parentSection&&<> / {parentSection.name}</>}{notes.memo.trim()&&<> · <Icon name="notes" size={11}/></>}</small>}</div>
      <div className="task-badges">{projectRow&&notes.memo.trim()&&<span className="task-note-marker" title={tr("메모 있음")}><Icon name="notes" size={13}/></span>}{notes.subtasks.length>0&&<span className="task-subtask-marker" title={tr("하위 할 일 {0}/{1} 완료",notes.subtasks.filter(s=>s.completed).length,notes.subtasks.length)}><Icon name="completed" size={12}/>{notes.subtasks.filter(s=>s.completed).length}/{notes.subtasks.length}</span>}{item.scheduledStartMinute!=null&&item.scheduledEndMinute!=null&&<span className="task-time-label">{formatMinute(item.scheduledStartMinute)}–{formatMinute(item.scheduledEndMinute)}</span>}{item.deadlineDate&&<DeadlineBadge date={item.deadlineDate} today={today}/>}{item.scheduledDate&&item.scheduledDate!==item.deadlineDate&&(view==='inbox'||view.startsWith('category:'))&&<span className="date-badge"><Icon name="calendar" size={12}/>{item.scheduledDate.slice(5).replace('-','/')}</span>}{day&&<span className={`day-badge ${dayDifference(item.deadlineDate!,today)<=0?'urgent':''}`}>{day}</span>}{canUseTaskQuickActions(view)&&<button className={`dday-pin ${item.ddayEnabled?'enabled':''}`} aria-label={`${item.title} D-Day ${item.ddayEnabled?tr("해제"):tr("등록")}`} aria-pressed={!!item.ddayEnabled} title={tr("D-Day 목록에 표시")} onClick={e=>{e.stopPropagation();void patchTask(item.id,ddayTogglePatch(item,today)).catch(()=>{});}}><Icon name="flag" size={14}/></button>}{view==='dday'?<button className="task-detail-shortcut dday-menu-button" aria-label={tr('{0} D-Day 항목 메뉴',item.title)} aria-haspopup="menu" aria-expanded={ddayMenu?.id===item.id} title={tr('{0} D-Day 항목 메뉴',item.title)} onClick={e=>{e.stopPropagation();const box=e.currentTarget.getBoundingClientRect();openDdayMenu(item.id,box.left,box.bottom);}}>⋯</button>:<button className="task-detail-shortcut" aria-label={tr("{0} 자세히", item.title)} title={tr("자세히 · Ctrl Enter")} onClick={e=>{e.stopPropagation();setInlineEdit(null);setDetailId(item.id);}}><Icon name="chevron" size={14}/></button>}</div>
    </div>;
  }
  const draftRow=()=>draft&&(view==='dday'?<DdayCreateInput title={draft.title} deadlineDate={draft.deadlineDate??''} categoryId={draft.categoryId} categories={data.categories} today={today} saving={saving>0} onTitle={title=>setDraft({...draft,title})} onDate={deadlineDate=>setDraft({...draft,deadlineDate})} onCategory={(categoryId,title)=>setDraft(current=>current?{...current,categoryId,sectionId:null,afterId:undefined,title}:null)} onSubmit={()=>void submitDraft()} onCancel={()=>setDraft(null)}/>:<QuickTaskInput enterSubmits={timeDraft||view==='map'} value={draft.title} onChange={title=>setDraft(current=>{if(!current)return current;const categories=workspaceData(regularData(dataRef.current)).categories,changed=timeDraft&&timeBlockProjectKey(current.title,current.categoryId,categories,today)!==timeBlockProjectKey(title,current.categoryId,categories,today);return {...current,title,...(changed?{newSectionName:null,newSectionProject:null}: {})};})} onSubmit={()=>void submitDraft()} onCancel={cancelDraft} categories={data.categories} knownTags={knownTaskTags(data.tasks)} today={today} saving={saving>0} context={draft}/>);
  function listGroup(label:string,rows:Task[],sectionId?:string|null,section?:Section,allowDraft=false,overdue=false){
    const matches=draft&&((view==='inbox'||view.startsWith('category:'))?draft.sectionId===sectionId:allowDraft);
    const editing=!!matches||!!(inlineEdit&&rows.some(t=>t.id===inlineEdit.id));
    const folded=!!section&&collapsedSections.has(section.id)&&!editing;
    const sectionStats=section?projectOverviewStats(projectTasks.filter(t=>t.sectionId===section.id),today):null;
    return <section {...(sectionView?dropTarget(categoryId,sectionId??null):{})} key={sectionId??label} className={`task-group ${section?'section-group':''} ${overdue?'overdue-group':''} ${view==='today'&&allowDraft?'today-group':''} ${folded?'section-collapsed':''}`} onClick={e=>{if(section&&!(e.target as HTMLElement).closest('button,input,textarea,select,.task-row,[data-edit-task-id]')){setSelected(null);setSelectedSection(section.id);setDetailId(null);}}}>
      {(label||section)&&<div data-section-id={section?.id} role={section?'group':undefined} aria-label={section?tr("{0} 섹션", section.name):undefined} className={`group-heading ${selectedSection===section?.id?'section-selected':''}`} tabIndex={section?0:undefined} onFocus={e=>{if(section&&e.target===e.currentTarget){setSelectedSection(section.id);setSelected(null);setDetailId(null);}}} onKeyDown={e=>{if(section&&e.target===e.currentTarget&&e.key==='Enter'){e.stopPropagation();setSelectedSection(section.id);setSelected(null);setDetailId(null);}}} onClick={()=>{if(section){setSelectedSection(section.id);setSelected(null);setDetailId(null);}}}>
        <h2>{section&&<button className="section-fold" aria-label={tr("{0} 섹션 {1}", section.name, folded?tr("펼치기"):tr("접기"))} aria-expanded={!folded} aria-controls={`section-body-${section.id}`} disabled={editing} title={editing?tr("편집을 마친 뒤 접을 수 있어요."):folded?tr("섹션 펼치기"):tr("섹션 접기")} onClick={e=>{e.stopPropagation();setSelected(null);setSelectedSection(section.id);setDetailId(null);userToggledSections.current.add(section.id);setCollapsedSections(current=>{const next=new Set(current);if(folded)next.delete(section.id);else next.add(section.id);return next;});}}><Icon name="chevron" size={17}/></button>}{label}<span>{view==='completed'||view==='trash'||query?rows.length:rows.filter(item=>!item.completedAt).length}</span>{selectedSection===section?.id&&<kbd>Ctrl ↑ ↓</kbd>}</h2>{sectionStats&&sectionStats.total>0&&<progress className="section-progress" value={sectionStats.completed} max={sectionStats.total} aria-label={tr("{0} 완료율",label)}/>} {section&&<div className="section-tools"><button className="text-button" disabled={editing} title={tr("다른 카테고리로 이동 · Ctrl Shift M")} aria-label={tr("{0} 섹션 이동", section.name)} onClick={e=>{e.stopPropagation();setSelected(null);setSelectedSection(section.id);setDetailId(null);setMovingSection(section.id);}}><Icon name="folder" size={14}/></button><button className="icon-button" aria-label={tr("{0} 섹션 위로", section.name)} onClick={e=>{e.stopPropagation();void mutate(current=>moveSection(current,section.id,-1)).catch(()=>{});}}>↑</button><button className="icon-button" aria-label={tr("{0} 섹션 아래로", section.name)} onClick={e=>{e.stopPropagation();void mutate(current=>moveSection(current,section.id,1)).catch(()=>{});}}>↓</button><button className="text-button" title={tr("섹션 이름 변경")} aria-label={tr("{0} 이름 변경", section.name)} onClick={e=>{e.stopPropagation();setNamed({kind:'section',id:section.id,name:section.name});}}><Icon name="edit" size={14}/></button><button className="icon-button" aria-label={tr("{0} 휴지통 이동", section.name)} onClick={e=>{e.stopPropagation();void mutate(current=>tombstone(current,'sections',section.id)).then(()=>inform(tr("섹션과 할 일을 휴지통에 보관했습니다."))).catch(()=>{});}}><Icon name="trash" size={14}/></button></div>}
      </div>}
      <div id={section?`section-body-${section.id}`:undefined} hidden={folded}>
      {matches&&!rows.some(t=>t.id===draft?.afterId)&&draftRow()}
      <div role="listbox" aria-multiselectable="true" aria-label={label||tr("할 일")}>{rows.map(item=><React.Fragment key={item.id}>{taskRow(item)}{matches&&draft?.afterId===item.id&&draftRow()}</React.Fragment>)}</div>
      {section&&rows.length===0&&!matches&&<button className="section-empty" onClick={()=>{setSelected(null);setSelectedSection(section.id);setDraft({categoryId,sectionId:section.id,title:''});}}>{tr("+ 이 섹션에 할 일 추가")}</button>}
      </div>
    </section>;
  }
  function taskContent(){
    if(view==='recovery'||(view==='study'&&!query))return null;
    if(inboxTriage)return <InboxUnclassified categories={data.categories} count={shown.length+(draft?1:0)} selectedCount={selectedIds.length} busy={saving>0||!!draft||!!inlineEdit} dropTarget={id=>dropTarget(id,null)} onAssign={assignInboxSelection} onAdd={()=>setNamed({kind:'category',name:''})}>{listGroup('',shown,null)}</InboxUnclassified>;
    if(view==='dday'){
      const onGroupChange=(id:string)=>{void closeInline.current().then(saved=>{if(!saved)return;setDdayGroup(id);setSelected(null);setDetailId(null);setDdayMenu(null);setDraft(current=>current?{...current,...ddayCreationContext(dataRef.current.categories,id,today),deadlineDate:current.deadlineDate}:null);});};
      return <div id="dday-view-panel" role="tabpanel" aria-labelledby={ddayDisplay==='calendar'?'dday-calendar-tab':'dday-timeline-tab'}>{ddayDisplay==='calendar'?<DdayCalendar tasks={shown} allTasks={allDdayTasks} colorTasks={visibleTasks(data,'dday',today,calendarDay,'',completionDisplay)} categories={active(data.categories)} group={effectiveDdayGroup} onGroupChange={onGroupChange} onAdd={beginTask} addDisabled={!!draft||saving>0} composer={draftRow()} today={today} month={ddayCalendarMonth} onMonth={setDdayCalendarMonth} selected={selected} onOpenTask={openDdayDetail} onTaskContextMenu={item=>openDdayDetail(item.id)}/>:<DdayTimeline tasks={shown} allTasks={allDdayTasks} rangeTasks={ddayRangeTasks} range={ddayRange} hiddenCount={unboundedShown.length-shown.length} onRangeChange={changeDdayRange} categories={active(data.categories)} group={effectiveDdayGroup} onGroupChange={onGroupChange} onAdd={beginTask} addDisabled={!!draft||saving>0} composer={draftRow()} today={today} renderTask={taskRow} onTaskContextMenu={item=>openDdayDetail(item.id)}/>}
        {studyTimelineRows.length>0&&<section className="study-timeline" aria-labelledby="study-timeline-heading">
          <h2 id="study-timeline-heading">{tr('공부 회차')}</h2>
          <StudyTaskList tasks={studyTimelineRows} {...studyActions} categories={data.categories} sections={data.sections} busy={saving>0} onOpenTask={openDdayDetail} onToggleTask={toggle}/>
        </section>}
      </div>;
    }
    if(view==='trash'&&!query)return <><TrashGroups data={data} busy={saving>0} onRestore={restoreContainer}/>{listGroup(tr("할 일"),shown)}</>;
    if(query||view==='completed'||view==='trash')return listGroup(query?tr("검색된 할 일"):'',shown);
    if(view==='timetable'||view==='routines'||view==='matrix'||view==='map')return null;
    if(view==='inbox'||view.startsWith('category:')){const unsectioned=shown.filter(t=>!t.sectionId&&!listFilter);const hasUnsectionedDraft=!!draft&&draft.sectionId===null;const groups=<>{(unsectioned.length||hasUnsectionedDraft)&&listGroup('',unsectioned,null)}{active(data.sections).filter(s=>s.categoryId===categoryId&&(!listFilter||s.id===listFilter)).map(s=>listGroup(s.name,shown.filter(t=>t.sectionId===s.id),s.id,s))}</>;return view==='inbox'?<div id="inbox-list-panel" role="tabpanel" aria-labelledby="inbox-list-tab">{groups}</div>:groups;}
    if(view==='today')return <>{[...new Set(shown.filter(t=>taskListDate(t,today)!<today).map(t=>taskListDate(t,today)!))].sort().map(day=>listGroup(tr("미뤄진 일 · {0}", new Date(`${day}T12:00:00`).toLocaleDateString(localeTag(),{month:'long',day:'numeric',weekday:'short'})),shown.filter(t=>taskListDate(t,today)===day),undefined,undefined,false,true))}{listGroup(tr("오늘 할 일"),shown.filter(t=>taskListDate(t,today)===today),undefined,undefined,true)}</>;

    if(view==='upcoming')return <>{draft&&draftRow()}{[...new Set(shown.map(t=>t.scheduledDate!))].sort().map(day=>listGroup(new Date(`${day}T12:00:00`).toLocaleDateString(localeTag(),{month:'long',day:'numeric',weekday:'short'}),shown.filter(t=>t.scheduledDate===day)))}</>;
    return <>{listGroup(tr("예정된 일"),shown.filter(t=>t.scheduledDate===calendarDay),undefined,undefined,true)}{listGroup(tr("마감일"),shown.filter(t=>t.deadlineDate===calendarDay&&!shown.some(other=>other.id===t.id&&other.scheduledDate===calendarDay)),undefined)}</>;
  }
  return <div style={{...(appearance==='classic'?CLASSIC_SECTION_BAND:{}),'--v2-sidebar-width':`${sidebarCollapsed?64:sidebarWidth}px`} as React.CSSProperties} className={`app-shell refined-workspace ${appearance==='classic'?'things-appearance':'theme-appearance'}`}>
    {activityArea!==null&&<ActivityHistory data={storedData} areaId={activityArea} localJournal={!isMacHost} onClose={()=>setActivityArea(null)}/>}
    {historyProjectId&&<ProjectHistory data={storedData} projectId={historyProjectId} onClose={()=>setHistoryProjectId(null)}/>}
    <aside className={`sidebar project-sidebar-shell ${sidebarCollapsed?'is-collapsed':''}`} data-project-sidebar-scheme={themeById(themeId).scheme}>
      {!sidebarCollapsed&&<button type="button" className="sidebar-resize" role="separator" aria-label={tr('사이드바 너비')} aria-orientation="vertical" aria-valuemin={240} aria-valuemax={320} aria-valuenow={sidebarWidth} onDoubleClick={()=>setSidebarWidth(280)} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();setSidebarWidth(n=>Math.min(320,Math.max(240,n+(e.key==='ArrowLeft'?-16:16))));}}} onPointerDown={e=>{sidebarResize.current={x:e.clientX,width:sidebarWidth};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(sidebarResize.current)setSidebarWidth(Math.min(320,Math.max(240,sidebarResize.current.width+e.clientX-sidebarResize.current.x)));}} onPointerUp={()=>{sidebarResize.current=null;}} onPointerCancel={()=>{sidebarResize.current=null;}}/>}
      <div className="category-label project-sidebar-header"><span title={tr('프로젝트')}>{tr('프로젝트')}</span><div className="project-header-actions">
       <button type="button" className="icon-button project-sidebar-toggle" data-project-action="toggle-sidebar" aria-label={sidebarCollapsed?tr('프로젝트 사이드바 펼치기'):tr('프로젝트 사이드바 접기')} title={`${sidebarCollapsed?tr('프로젝트 사이드바 펼치기'):tr('프로젝트 사이드바 접기')} · ${isMacHost?'⌘ /':'Ctrl + /'}`} aria-keyshortcuts={isMacHost?'Meta+/':'Control+/'} aria-expanded={!sidebarCollapsed} aria-controls="project-navigation" onClick={toggleProjectSidebar}><Icon name={sidebarCollapsed?'expand-sidebar':'collapse-sidebar'} size={16}/></button>
       <button type="button" className="icon-button" data-project-action="find-project" aria-label={tr('카테고리 찾기')} title={tr('카테고리 찾기')} onClick={()=>setCategorySearch(true)}><Icon name="search" size={14}/></button>
       <button type="button" className="icon-button" data-project-action="sort-name" aria-label={tr('카테고리 이름순 정렬')} title={tr('카테고리 이름순 정렬')} aria-pressed={categoryOrderMode==='name'} onClick={resetSidebarCategories}><Icon name="sort-alpha" size={15}/></button>
       <button type="button" className="icon-button" data-project-action="sort-manual" aria-label={tr('수동 순서 보기')} title={tr('수동 순서 보기')} aria-pressed={categoryOrderMode==='manual'} onClick={()=>setCategoryOrderMode('manual')}><Icon name="sort-manual" size={14}/></button>
       <button type="button" className="icon-button" data-project-action="projects" aria-label={tr('영역·목록 관리')} title={tr('영역·목록 관리')} onClick={()=>{setDetailId(null);setOrganizationProject(null);setOrganizationOpen(true);}}><Icon name="folder" size={14}/></button>
       <button type="button" className="icon-button" data-project-action="add" aria-label={tr('프로젝트 추가')} title={tr('프로젝트 추가')} onClick={()=>setNamed({kind:'category',name:''})}><Icon name="plus" size={16}/></button>
      </div></div>
      <CategorySidebar collapsed={sidebarCollapsed} orderMode={categoryOrderMode} categories={data.categories} view={view} busy={saving>0} count={id=>navCount(`category:${id}`)} onNavigate={id=>navigate(`category:${id}`)} onMenu={(id,x,y)=>setCategoryMenu({id,x,y})} onReorder={(id,targetId,edge)=>changeCategoryOrder(rows=>reorderCategories(rows,id,targetId,edge,categoryOrderMode))} taskDropTarget={id=>dropTarget(id,null)} onCategoryDragStart={endTaskDrag} onAdd={()=>setNamed({kind:'category',name:''})} filtering={!!query}/>
      {importantDdays.length>0&&<section className="important-ddays" aria-label={tr('중요 D-Day')}><div className="important-ddays-list">{importantDdays.map(item=><button type="button" key={item.id} title={item.title} onClick={()=>openImportantDday(item)}><strong>{ddayCalendarLabel(item.deadlineDate!,today)}</strong><span>{item.title}</span></button>)}</div></section>}
      <div className="sidebar-bottom">
        <SidebarStatus remote={syncStatus} pending={saving} error={fatal||(writeError.current&&!uncertainCommand?tr('저장 실패'):'')} loading={loading} uncertain={uncertainCommand}/>
        <div className="sidebar-preferences"><GoogleCalendarSyncButton calendar={googleCalendar} inform={inform}/><MythThemeIdentity id={themeId} onOpen={()=>{setHistoryProjectId(null);setSettingsSurface('theme');setSettings(true);}}/><button className="icon-button sidebar-settings" aria-label={tr("설정")} title={tr("설정")+" · "+(isMacHost?"⌘ ,":"Ctrl ,")} onClick={()=>openSettings()}><Icon name="settings" size={18}/></button></div>
      </div>
    </aside>
    <main className={`workspace ${(!['timetable','calendar','dday','routines','matrix','attachments','recovery','study','map'].includes(view)||query)?'list-workspace':''} ${view==='map'&&!query?'map-workspace':''} ${view==='timetable'?'timetable-workspace':''} ${view==='dday'?'dday-timeline-workspace':''}`}>
      <GlobalNavigation blocked={historyBlocked||!!inlineEdit} onError={inform} items={[
       NAV.map(item=>({id:item.id,label:tr(item.label),icon:<Icon name={item.icon} size={20}/>,selected:view===item.id&&!query,action:()=>{
         if(item.id==='study'){showStudyPlans();return;}
         if(item.id==='timetable'){setTimeTableDay(dateKey());setTimeTableNowRequest(true);}
         navigate(item.id);
       }})),
       [{id:'tags',label:tr('태그'),icon:<Icon name="tag" size={20}/>,action:()=>setTagLibrary(true)},{id:'search',label:tr('빠르게 찾기'),icon:<Icon name="search" size={20}/>,action:()=>setSearchOpen(true)},{id:'map',label:tr('할 일 관계도'),icon:<Icon name="map"/>,selected:view==='map'&&!query,action:()=>navigate('map')}]
      ]}/>
      <div className="content-scroll">
        {listFilter&&view.startsWith('category:')&&<button className="v2-list-back" onClick={()=>setListFilter(null)}>‹ {category?.name} · {tr('영역 전체')}</button>}
        <header className="page-header"><div className="eyebrow">{view==='today'?tr("MAKE ROOM FOR WHAT MATTERS"):view==='calendar'?tr("A LITTLE PLANNING, A LOT OF CLARITY"):tr("ONE THING AT A TIME")}</div><div className="heading-row"><h1 aria-label={title}>{view.startsWith('category:')&&!query&&!listFilter?<ProjectTitle key={categoryId} name={category?.name??title} onSave={(name,expected)=>renameProjectInline(categoryId,name,expected)}/>:title}</h1>{view==='study'&&!query&&<button type="button" className="primary" disabled={loading||!!fatal||saving>0} onClick={()=>{setDetailId(null);setStudyPlanOpen(true);}}>{tr('새 공부 계획')}</button>}</div></header>
        {searchOpen&&<div className="search-field"><Icon name="search"/><input ref={searchRef} aria-label={tr("할 일 검색")} role="combobox" aria-autocomplete="list" aria-expanded={categoryMatches.length>0} aria-controls={categoryMatches.length?'category-results-list':undefined} aria-activedescendant={activeCategoryResult?'search-category-'+activeCategoryResult.id:undefined} value={query} onChange={e=>{setQuery(e.target.value);setSelected(null);setCategoryResultIndex(0);}} onKeyDown={e=>{
          if(e.nativeEvent.isComposing||e.keyCode===229)return;
          if(e.ctrlKey||e.metaKey||e.altKey)return;
          if((e.key==='ArrowDown'||e.key==='ArrowUp')&&categoryMatches.length){e.preventDefault();e.stopPropagation();setCategoryResultIndex(i=>(Math.min(i,categoryMatches.length-1)+(e.key==='ArrowDown'?1:-1)+categoryMatches.length)%categoryMatches.length);}
          if(e.key==='Enter'&&activeCategoryResult){e.preventDefault();e.stopPropagation();navigate(activeCategoryResult.id==='inbox'?'inbox':`category:${activeCategoryResult.id}`);}
        }} placeholder={tr("카테고리, 제목, 메모를 검색하세요")}/><button className="icon-button" aria-label={tr("검색 닫기")} onClick={()=>{setSearchOpen(false);setQuery('');}}><Icon name="close"/></button></div>}
        {query&&categoryMatches.length>0&&<section className="category-results"><h2>{tr("카테고리로 바로 이동 ")}<small>{tr("↑ ↓ 선택 · Enter 이동")}</small></h2><div id="category-results-list" role="listbox" aria-label={tr("카테고리 검색 결과")}>{categoryMatches.map((c,i)=><button role="option" aria-selected={activeCategoryResult?.id===c.id} id={'search-category-'+c.id} onMouseEnter={()=>setCategoryResultIndex(i)} style={activeCategoryResult?.id===c.id?{background:'var(--accent-soft)',outline:'2px solid var(--accent)',outlineOffset:-2}:undefined} key={c.id} aria-label={tr("{0} 카테고리로 이동", c.name)} onClick={()=>navigate(c.id==='inbox'?'inbox':`category:${c.id}`)}><Icon name="folder" size={16}/><span>{c.name}</span><Icon name="chevron" size={15}/></button>)}</div></section>}
        {view==='inbox'&&!query&&<InboxTabs tab={inboxTab} count={unfinishedShown.length} disabled={!!draft||saving>0} onChange={changeInboxTab}/>}
        {sectionView&&<ProjectOverview tasks={projectTasks} sections={categorySections} today={today} selectedSection={navigationSection} disabled={!!draft||saving>0} editable={view.startsWith('category:')} onJump={jumpToProjectSection} onAdd={()=>setNamed({kind:'section',name:''})} onRename={()=>setNamed({kind:'category',id:categoryId,name:category?.name??''})} onHistory={()=>setHistoryProjectId(categoryId)} onActivity={()=>setActivityArea(categoryId)} onLegacy={()=>void changeProjectLegacy(categoryId,true).catch(()=>{})} onDelete={()=>requestDeleteCategory(categoryId)}/>}
        {loading?<div className="empty-state"><p>{tr("하루를 불러오고 있어요…")}</p></div>:fatal?<div className="error-panel"><h2>{tr("데이터베이스를 열 수 없습니다")}</h2><p>{tr(fatal)}</p><button className="primary" onClick={()=>location.reload()}>{tr("다시 시도")}</button></div>:<>
          {view==='map'&&!query&&<>{draftRow()}<TaskMap data={data} tasks={visibleTasks(data,'map',today,calendarDay,'','strike')} busy={!!draft||saving>0} reveal={mapReveal} onOpen={openTaskDetail} onToggle={toggle} onAdd={id=>{setTimeDraft(false);setDetailId(null);setDraft({categoryId:id,sectionId:null,title:''});}}/></>}
          {view==='matrix'&&!query&&<EisenhowerMatrix data={displayedData} mutate={mutate} onOpenTask={openTaskDetail} onToggleTask={id=>{const t=dataRef.current.tasks.find(t=>t.id===id);if(t)return toggle(t);}} onStartQuickClassification={()=>setDetailId(null)} onUndoPriority={isMacHost?undefined:async entry=>{setSaving(n=>n+1);const work=queue.current.then(async()=>{try{updateData(await commandClient.current!.execute<Snapshot>('operations.undoPriority',{taskId:entry.id,before:entry.before,after:entry.after,clientCommandId:crypto.randomUUID()}));}finally{setUncertainCommand(!!commandClient.current?.pending);}});queue.current=work.then(()=>{writeError.current=false;}).catch(e=>{writeError.current=true;inform(e instanceof Error?e.message:String(e));}).finally(()=>{setSaving(n=>n-1);void refreshSync();});await work;}}/>}
          {view==='routines'&&<Routines data={storedData} mutate={mutate}/>}
          {view==='study'&&!query&&<><StudyPlanView plans={studyPlans} today={today} onAssign={(task,exam)=>setAssignStage({task,exam})} {...studyActions} categories={data.categories} sections={data.sections} busy={saving>0} onOpenTask={openTaskDetail} onToggleTask={toggle} onAdd={plan=>{setAppendStudy(plan);setStudyPlanOpen(true);}}/>{studySyncIssue&&<p className="study-sync-note" role="status">{tr(studySyncIssue)}</p>}</>}
          {view==='attachments'&&<AttachmentManager items={attachments} onDelete={deleteAttachment}/>}
          {view==='recovery'&&<RecoveryView data={storedData} busy={saving>0} onRestore={restoreRecovery}/>}
          {view==='today'&&!query&&<div className="today-summary"><div className="sun-disc"><Icon name="today" size={29}/></div><div><strong>{unfinishedShown.length?tr("{0}개의 할 일, 하나씩 차근차근.", unfinishedShown.length):tr("오늘은 어떤 하루를 만들까요?")}</strong><p>{unfinishedShown.length?tr("가장 중요한 일부터 시작해 보세요."):tr("새 할 일을 추가해 하루를 시작해 보세요.")}</p></div><div className="summary-number">{String(unfinishedShown.length).padStart(2,'0')}<small>TO DO</small></div></div>}
          {view==='dday'&&!query&&<div className="dday-summary"><div><Icon name="flag" size={25}/><strong>{unfinishedShown.length}{tr("개의 중요한 날")}</strong><p>{tr("할 일의 깃발 버튼을 누르거나 $30으로 빠르게 등록하세요.")}</p></div><div className="dday-stat"><strong>{unfinishedShown.filter(t=>t.deadlineDate===today).length}</strong><span>{tr("오늘 D-Day")}</span></div></div>}
          {view==='calendar'&&!query&&<MonthCalendar onMove={(id,kind,day)=>patchTask(id,kind==='deadline'?{deadlineDate:day}:{scheduledDate:day}).then(()=>inform(tr("날짜를 변경했습니다.")))} data={data} today={today} selected={calendarDay} month={month} onMonth={setMonth} onOpenDay={day=>{setTimeTableDay(day);navigate('timetable');setCalendarReturn({month,day});}} onSelect={day=>{setCalendarDay(day);setDraft(null);setDetailId(null);setSelected(null);setSelectedSection(null);}}/>}
          {view==='calendar'&&!query&&<div className="selected-date">{calendarDateLabel(calendarDay,dateDisplay,localeTag())}</div>}
          {view==='timetable'&&calendarReturn&&<button className="secondary" style={{marginBottom:16}} aria-label={tr("캘린더로 돌아가기")} title={tr("캘린더로 돌아가기 · Alt + ←")} onClick={returnToCalendar}>{tr("← 캘린더로 돌아가기 ")}<kbd>Alt ←</kbd></button>}
          {view==='timetable'&&!query&&<TimeTable onApplyDayPlan={applyDayPlan} dayCalendarReady={dayCalendar.ready} dayCalendarError={!!googleCalendar.error} externalBusy={googleCalendar.busy} tasks={timetableTasks} categories={storedData.categories} sections={data.sections} date={timeTableDay} scope={timeTableScope} onScopeChange={changeTimeTableScope} revealTask={timeTableReveal} onRevealHandled={()=>setTimeTableReveal(null)} nowRequest={timeTableNowRequest} onNowRequestHandled={()=>setTimeTableNowRequest(false)} onDateChange={day=>{setTimeTableDay(day);setSelected(null);setInlineEdit(null);}} completionDisplay={completionDisplay} selectedId={selected} externalEvents={dayCalendar.events} onOpenExternal={openGoogleEvent} googleToolbar={<><GoogleCalendarToolbar calendar={googleCalendar}/>{!googleCalendar.status?.connected&&<button className="text-button" onClick={()=>openSettings('calendar')}>{tr("Google Calendar 연결 설정")}</button>}</>} onOpenTask={openTaskDetail} onCreate={beginTimeTask} onStudyPlan={()=>showStudyPlans(true)} onCarryOver={placeCarryOver} onUnplace={id=>patchTask(id,{scheduledStartMinute:null,scheduledEndMinute:null})} onReschedule={(id,start,end)=>patchTask(id,{scheduledDate:timeTableDay,scheduledStartMinute:start,scheduledEndMinute:end})} onSelect={id=>{setSelected(id);setSelectedSection(null);setDetailId(current=>current&&id?id:null);}}/>}
          {view==='dday'&&<div className="dday-view-tabs" role="tablist" aria-label={tr("D-Day 보기")} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const next=event.key==='Home'?'timeline':event.key==='End'?'calendar':ddayDisplay==='timeline'?'calendar':'timeline';document.getElementById(next==='calendar'?'dday-calendar-tab':'dday-timeline-tab')?.focus();changeDdayDisplay(next);}}><button id="dday-timeline-tab" role="tab" tabIndex={ddayDisplay==='timeline'?0:-1} className={ddayDisplay==='timeline'?'primary':'secondary'} aria-selected={ddayDisplay==='timeline'} aria-controls="dday-view-panel" onClick={()=>changeDdayDisplay('timeline')}>{tr("타임라인")}</button><button id="dday-calendar-tab" role="tab" tabIndex={ddayDisplay==='calendar'?0:-1} className={ddayDisplay==='calendar'?'primary':'secondary'} aria-selected={ddayDisplay==='calendar'} aria-controls="dday-view-panel" onClick={()=>changeDdayDisplay('calendar')}>{tr("캘린더")}</button></div>}
          {taskContent()}
          {!inboxTriage&&!(view==='dday'&&ddayDisplay==='calendar')&&view!=='recovery'&&view!=='timetable'&&view!=='routines'&&view!=='matrix'&&(view!=='map'||query)&&(view!=='study'||query)&&!studyTimelineRows.length&&!(view==='dday'&&ddayDisplay==='timeline'&&ddayRange.mode!=='all'&&unboundedShown.length>0)&&!shown.length&&!draft&&!(view==='trash'&&(data.categories.some(c=>c.deletedAt)||data.sections.some(s=>s.deletedAt)))&&!(query&&categoryMatches.length>0)&&<div className="empty-state"><div className="empty-symbol"><Icon name={view==='dday'?'flag':view==='trash'?'trash':view==='completed'?'completed':query?'search':'inbox'} size={35}/></div><h2>{query?tr("일치하는 할 일이 없어요"):view==='dday'?tr("기억하고 싶은 날을 지정해 보세요"):view==='trash'?tr("휴지통이 비어 있어요"):view==='completed'?tr("작은 성취가 쌓이는 곳"):view==='calendar'?tr("아직 비어 있는 하루"):view==='upcoming'?tr("다가올 계획을 담아 보세요"):tr("생각을 내려놓을 공간")}</h2><p>{query?tr("다른 단어로 검색해 보세요."):view==='dday'?tr("할 일 상세에서 D-Day로 사용을 켜면 여기에 표시됩니다."):view==='trash'?tr("보관한 항목은 이곳에서 복원할 수 있어요."):view==='completed'?tr("할 일을 완료하면 이곳에 기록됩니다."):view==='upcoming'?tr("할 일에 예정일을 지정하면 날짜별로 나타납니다."):tr("Ctrl + N으로 첫 번째 할 일을 추가하세요.")}</p></div>}
          {view==='inbox'&&!inboxTriage&&<button className="section-add" onClick={()=>setNamed({kind:'section',name:''})}><Icon name="plus" size={16}/> {tr(" 새 섹션 ")}<kbd>Ctrl Shift N</kbd></button>}
        </>}
      </div>
      {(view!=='map'||query)&&<footer className="workspace-footer"><span><kbd>↑</kbd><kbd>↓</kbd> {tr(" 선택 ")}<span className="footer-dot">·</span> {view==='dday'?<span>{tr('우클릭 또는 ⋯ · D-Day 관리')}</span>:<><kbd>{isMacHost?'⌘ K':'Ctrl K'}</kbd> {tr(" 완료 / 해제 ")}</>}<span className="footer-dot">·</span> <kbd>{isMacHost?'⌘ Z':'Ctrl Z'}</kbd> {tr("완료·삭제·D-Day 되돌리기")}<span className="footer-dot">·</span> <kbd>Enter</kbd> {tr(view==='calendar'||view==='timetable'||(view==='dday'&&ddayDisplay==='calendar')?' 자세히 ':" 바로 수정 ")}<span className="footer-dot">·</span> <kbd>Ctrl Enter</kbd> {tr(" 자세히")}</span><span>{tr("천천히, 꾸준히.")}</span></footer>}
    </main>
    {datePicker&&<TaskDatePicker key={datePicker.id} taskId={datePicker.id} title={datePicker.title} initialDate={datePicker.date} today={today} anchor={datePicker.anchor} onClose={()=>setDatePicker(null)} onSave={day=>mutate(current=>isStudySlot(datePicker.id)?
      patchStudySlot(current,datePicker.id,{scheduledDate:day}):planTaskScheduledDate(current,datePicker.id,day,datePicker.date))}/>}
    {task&&<TaskDetail onTransfer={selectedStudySlot?undefined:async(ids,target,expected)=>{
        await mutate(current=>transferChecklistItems(current,task.id,target,ids,expected));
        return dataRef.current.tasks.find(row=>row.id===task.id)!.notes;
      }} Icon={Icon} remoteState={syncStatus} onDiscardedWrite={()=>{if(!commandClient.current?.pending){writeError.current=false;void refreshSync();}}} ddayOnly={view==='dday'&&task.ddayEnabled} onRemoveDday={()=>requestDdayRemoval(task.id)} archived={view==='trash'||!!task.deletedAt} key={task.id} task={task} data={data} today={today} studySlot={!!selectedStudySlot} onStudyMaterial={canLinkStudy&&detailsByStudyTask.get(task.id)?.material?()=>openStudyMaterial(detailsByStudyTask.get(task.id)!.material!):undefined} attachments={attachments.filter(a=>a.taskId===attachmentTaskId)} onAttachment={(file,data)=>addAttachment(attachmentTaskId!,file,data)} onDeleteAttachment={deleteAttachment} onClose={()=>setDetailId(null)} onPatch={(patch,expectedNotes,expectedOrganization)=>{if(view==='dday'&&patch.ddayEnabled===false){requestDdayRemoval(task.id);return Promise.resolve();}return patchTask(task.id,patch,expectedNotes,expectedOrganization);}} onPriorityChange={(value,expected)=>mutate(current=>setTaskPriority(current,selectedStudySlot?.parent.id??task.id,value,{expected,strict:true}))} onToggle={()=>toggle(task)} onTrash={()=>{if(!selectedStudySlot){trash(task);return;}void patchTask(task.id,{scheduledDate:null}).then(()=>setDetailId(null)).catch(()=>{});}} onRestore={()=>void mutate(current=>restoreTask(current,task)).then(()=>setDetailId(null)).catch(()=>{})}/>}
    {assignStage&&detailsByStudyTask.has(assignStage.task.id)&&<StageAssignmentDialog task={assignStage.task} examTask={assignStage.exam}
      detail={detailsByStudyTask.get(assignStage.task.id)!} onClose={()=>setAssignStage(null)}
      onSave={preview=>mutate(current=>stageAssignmentChanges(current,preview))}/>}
    {studyPlanOpen&&(legacyStudyDialog?<StudyPlanDialog date={studyPlanStart.date} defaultProject={studyPlanStart.categoryId} categories={data.categories} sections={data.sections} onSave={saveStudyPlan} onClose={closeStudyPlan}/>:
      <ExamPlanDialog date={studyPlanStart.date} defaultProject={studyPlanStart.categoryId} plan={appendStudy} categories={data.categories} sections={data.sections} canLink={canLinkStudy} onSave={saveExamPlan} onLegacy={()=>setLegacyStudyDialog(true)} onClose={closeStudyPlan}/>)}
    {timeDraft&&draft&&<div className="overlay" onMouseDown={e=>{if(e.button===0&&e.target===e.currentTarget&&!draftSubmission.current){setDraft(null);setTimeDraft(false);}}}><div className="dialog time-draft-modal" role="dialog" aria-modal="true" aria-label={tr("시간 블록 만들기")}><div className="dialog-heading"><h2>{tr("시간 블록 만들기")}</h2><button className="icon-button" aria-label={tr("시간 블록 취소")} disabled={saving>0} onClick={cancelDraft}>×</button></div><p className="hint">{draft.scheduledDate} · {formatMinute(draft.scheduledStartMinute??0)}–{formatMinute(draft.scheduledEndMinute??30)}</p><TimeBlockClassification scope={timeTableScope} onShowAll={()=>{const error=changeTimeTableScope('all');if(error)inform(error);}} draft={draft} categories={data.categories} sections={data.sections} today={today} saving={saving>0} onChange={value=>setDraft(current=>current?{...current,...value,afterId:null}:null)}/>{draftRow()}</div></div>}
    {ddayMenu&&data.tasks.find(item=>item.id===ddayMenu.id&&item.ddayEnabled&&!item.deletedAt)&&<DdayContextMenu task={data.tasks.find(item=>item.id===ddayMenu.id)!} x={ddayMenu.x} y={ddayMenu.y} onClose={closeDdayMenu} onEdit={()=>openDdayDetail(ddayMenu.id)} onRemove={()=>requestDdayRemoval(ddayMenu.id)}/>}
    {removeDdayId&&data.tasks.find(item=>item.id===removeDdayId)&&<ConfirmDdayRemoval task={data.tasks.find(item=>item.id===removeDdayId)!} busy={ddayRemovalBusy} error={ddayRemovalError} onCancel={cancelDdayRemoval} onConfirm={()=>void removeDday()}/>}
    {categoryMenu&&data.categories.find(c=>c.id===categoryMenu.id&&!c.deletedAt)&&<CategoryContextMenu category={data.categories.find(c=>c.id===categoryMenu.id)!} x={categoryMenu.x} y={categoryMenu.y} ordering={{busy:saving>0,canMoveUp:sidebarCategories(data.categories,categoryOrderMode).findIndex(row=>row.id===categoryMenu.id)>0,canMoveDown:sidebarCategories(data.categories,categoryOrderMode).findIndex(row=>row.id===categoryMenu.id)<sidebarCategories(data.categories,categoryOrderMode).length-1,manual:categoryOrderMode==='manual'&&hasManualCategoryOrder(data.categories),onManual:()=>{setCategoryMenu(null);setCategoryOrderMode('manual');},onMoveTop:()=>{const id=categoryMenu.id;setCategoryMenu(null);void changeCategoryOrder(rows=>{const first=sidebarCategories(rows,categoryOrderMode)[0];return first?reorderCategories(rows,id,first.id,'before',categoryOrderMode):[];}).catch(()=>{});},onMoveBottom:()=>{const id=categoryMenu.id;setCategoryMenu(null);void changeCategoryOrder(rows=>{const last=sidebarCategories(rows,categoryOrderMode).at(-1);return last?reorderCategories(rows,id,last.id,'after',categoryOrderMode):[];}).catch(()=>{});},onMoveUp:()=>moveSidebarCategory(categoryMenu.id,-1),onMoveDown:()=>moveSidebarCategory(categoryMenu.id,1),onReset:resetSidebarCategories}} onAddSection={()=>{const id=categoryMenu.id;setCategoryMenu(null);setNamed({kind:'section',categoryId:id,name:''});}} onClose={()=>setCategoryMenu(null)} onRename={()=>{const item=data.categories.find(c=>c.id===categoryMenu.id)!;setCategoryMenu(null);setNamed({kind:'category',id:item.id,name:item.name});}} onManageGroups={()=>{const id=categoryMenu.id;setCategoryMenu(null);setOrganizationProject(id);setOrganizationOpen(true);}} onColor={()=>{const id=categoryMenu.id;setCategoryMenu(null);setProjectColorId(id);}} onLegacy={()=>{const id=categoryMenu.id;setCategoryMenu(null);void changeProjectLegacy(id,true).catch(()=>{});}} onDelete={()=>requestDeleteCategory(categoryMenu.id)}/>}
    {sectionMenu&&data.sections.find(s=>s.id===sectionMenu.id&&!s.deletedAt)&&(()=>{const section=data.sections.find(s=>s.id===sectionMenu.id)!,rows=active(data.sections).filter(s=>s.categoryId===section.categoryId),index=rows.findIndex(s=>s.id===section.id);const move=(to:number)=>{const target=rows[to];setSectionMenu(null);if(target)void mutate(current=>reorderLists(current.sections,section.id,target.id,to<index?'before':'after')).catch(()=>{});};return <SectionContextMenu section={section} x={sectionMenu.x} y={sectionMenu.y} busy={saving>0} onClose={()=>setSectionMenu(null)} onRename={()=>{setSectionMenu(null);setNamed({kind:'section',id:section.id,categoryId:section.categoryId,name:section.name});}} onMove={()=>{setSectionMenu(null);setDetailId(null);setMovingSection(section.id);}} onDelete={()=>{setSectionMenu(null);void mutate(current=>tombstone(current,'sections',section.id)).catch(()=>{});}} ordering={{canMoveUp:index>0,canMoveDown:index<rows.length-1,onMoveUp:()=>move(index-1),onMoveDown:()=>move(index+1),onMoveTop:()=>move(0),onMoveBottom:()=>move(rows.length-1)}}/>;})()}
    {deleteCategoryId&&data.categories.find(c=>c.id===deleteCategoryId&&!c.deletedAt)&&<ConfirmCategoryDelete category={data.categories.find(c=>c.id===deleteCategoryId)!} data={data} busy={saving>0} onCancel={()=>setDeleteCategoryId(null)} onConfirm={()=>void deleteCategory()}/>}
    {named&&<V2Dialog title={named.id?tr("이름 변경"):named.kind==='category'?tr("새 영역"):tr("새 목록")} onClose={()=>setNamed(null)} busy={saving>0}><form onSubmit={e=>{e.preventDefault();void createName();}}><label>{tr("이름")}<input autoFocus aria-label={named.kind==='category'?tr("영역 이름"):tr("목록 이름")} maxLength={160} value={named.name} onChange={e=>setNamed({...named,name:e.target.value})}/></label><button className="primary full" disabled={!named.name.trim()||saving>0}>{tr("저장")}</button></form></V2Dialog>}
    {movingSection&&data.sections.some(s=>s.id===movingSection)&&<ListMoveDialog blockedReason={isMacHost?tr('이 기기에서는 안전한 목록 이동 기록을 지원하지 않습니다.'):syncStatus===null?tr('동기화 상태를 확인하는 중입니다.'):syncStatus.configured?tr('동기화 중인 목록 이동은 다른 기기의 변경 확인이 필요합니다. 현재 연결에서는 이 기능을 사용할 수 없습니다.'):undefined} key={movingSection} data={data} id={movingSection} onMove={async(destination,name,fingerprint)=>{await mutate(current=>planListMove(current,movingSection,destination,name,fingerprint));navigate(`category:${destination}`);setSelectedSection(movingSection);setListFilter(movingSection);expandSection(movingSection);}} onClose={()=>setMovingSection(null)}/>}
    {moveIds&&<CategorySearch title={tr("할 일 {0}개 이동", moveIds.length)} categories={data.categories} onSelect={id=>void moveSelected(id)} onClose={()=>setMoveIds(null)}/>}
    {categorySearch&&<CategorySearch categories={data.categories} onSelect={id=>{setCategorySearch(false);navigate(id==='inbox'?'inbox':`category:${id}`);}} onClose={()=>setCategorySearch(false)}/>}
    {tagLibrary&&<TagLibrary data={data} canSelect={!draft&&!inlineEdit} onClose={()=>setTagLibrary(false)} onSelect={searchTag}/>}
    {settings&&settingsSurface==='theme'&&<ThemeSettings themeId={themeId} onTheme={async id=>{await setTheme(id);changeAppearance('theme');}} themeError={themeError} appearance={appearance} onAppearance={changeAppearance} onClose={()=>setSettings(false)}/>}
    {settings&&settingsSurface==='general'&&<Settings hasConflictCopies={hasConflictCopies} showConflictCopies={showConflictCopies} onShowConflictCopies={setShowConflictCopies} historyCounts={{completed:navCount('completed'),trash:navCount('trash'),recovery:recoveryItems(storedData).length}} historyDisabled={!!draft||!!inlineEdit||!!document.querySelector('.routine-editor')} onOpenHistory={next=>{setSettings(false);navigate(next);}} onOpenOperations={()=>{setSettings(false);setOperationsOpen(true);}} onOpenActivity={()=>{setSettings(false);setActivityArea('all');}} tab={settingsTab} onTab={setSettingsTab} completionDisplay={completionDisplay} onCompletionDisplay={setCompletionDisplay} completionDisplayError={completionDisplayError} onClose={()=>setSettings(false)} onChanged={()=>{void refreshSync();}} onSync={sync} googleCalendar={googleCalendar} inform={inform}/>}
    {uncertainCommand&&<div className="command-pending" role="alert"><span>{tr('처리 결과를 확인 중입니다.')}</span><button className="secondary" disabled={saving>0} onClick={()=>{setSaving(n=>n+1);void commandClient.current!.resume<Snapshot>().then(()=>bridge<Snapshot>('snapshot')).then(next=>{updateData(next);writeError.current=false;setUncertainCommand(false);setFatal('');setLoading(false);}).catch(e=>inform((e as Error).message)).finally(()=>setSaving(n=>n-1));}}>{tr('다시 확인')}</button></div>}
    {organizationOpen&&<OrganizationManager key={organizationProject??'all'} initialProject={organizationProject} data={regularData(storedData)} onGroupMenu={(id,x,y)=>{setOrganizationOpen(false);setSectionMenu({id,x,y});}} onGroupReorder={(id,target,edge)=>mutate(current=>reorderLists(current.sections,id,target,edge))} onLegacy={changeProjectLegacy} onActivity={id=>{setOrganizationOpen(false);setActivityArea(id);}} onClose={()=>setOrganizationOpen(false)} onAdd={(kind,parent)=>{setOrganizationOpen(false);setNamed({kind,categoryId:parent,name:''});}} onRename={(kind,id,parent)=>{const row=data[kind==='category'?'categories':'sections'].find(r=>r.id===id);if(row){setOrganizationOpen(false);setNamed({kind,id,categoryId:parent,name:row.name});}}} onSelect={(area,list)=>{setOrganizationOpen(false);navigate(`category:${area}`);if(list){setListFilter(list);setSelectedSection(list);expandSection(list);}}}/>}
    {projectColorId&&data.categories.some(row=>row.id===projectColorId)&&<ProjectColorPicker project={data.categories.find(row=>row.id===projectColorId)!} onClose={()=>setProjectColorId(null)} onSave={color=>mutate(current=>setProjectColor(current,projectColorId,color))}/>}
    {operationsOpen&&<OperationHistory onClose={()=>setOperationsOpen(false)} onAction={applyOperation}/>}
    {completionPrompt&&<V2Dialog title={tr('하위 할 일도 완료할까요?')} onClose={()=>setCompletionPrompt(null)} busy={saving>0}><p>{tr('미완료 하위 항목이 있습니다. 완료할 범위를 선택하세요.')}</p><div className="button-row"><button className="secondary" disabled={saving>0} onClick={()=>setCompletionPrompt(null)}>{tr('취소')}</button><button className="secondary" disabled={saving>0} onClick={()=>void finishParentCompletion(false).catch(()=>{})}>{tr('부모만 완료')}</button><button className="primary" disabled={saving>0} onClick={()=>void finishParentCompletion(true).catch(()=>{})}>{tr('하위 항목도 완료')}</button></div></V2Dialog>}
    {toast&&<div className="toast" role="status"><Icon name="check" size={16}/>{tr(toast)}<button className="icon-button" aria-label={tr("알림 닫기")} onClick={()=>setToast('')}><Icon name="close" size={14}/></button></div>}
  </div>;
}

function CompletionDisplayPicker({value,onChange}:{value:CompletionDisplay;onChange:(value:CompletionDisplay)=>Promise<void>}){
  return <div className="completion-options" role="radiogroup" aria-label={tr("완료한 할 일 표시")}>
    <label className={`completion-option ${value==='hide'?'chosen':''}`}><input type="radio" name="completion-display" aria-label={tr("완료하면 바로 숨기기")} checked={value==='hide'} onChange={()=>void onChange('hide')}/><span><strong>{tr("바로 숨기기")}</strong><small>{tr("완료한 일 목록에서 다시 확인할 수 있어요.")}</small></span></label>
    <label className={`completion-option ${value==='strike'?'chosen':''}`}><input type="radio" name="completion-display" aria-label={tr("완료하면 취소선으로 남기기")} checked={value==='strike'} onChange={()=>void onChange('strike')}/><span><strong>{tr("취소선으로 남기기")}</strong><small><s>{tr("완료한 할 일")}</s>{tr("을 흐리게 표시하고 원래 자리에 둡니다.")}</small></span></label>
  </div>;
}

function Settings({hasConflictCopies,showConflictCopies,onShowConflictCopies,historyCounts,historyDisabled,onOpenHistory,onOpenOperations,onOpenActivity,tab,onTab,completionDisplay,onCompletionDisplay,completionDisplayError,onClose,onChanged,onSync,googleCalendar,inform}: {hasConflictCopies:boolean;showConflictCopies:boolean;onShowConflictCopies:(show:boolean)=>void;historyCounts:Record<HistoryView,number>;historyDisabled:boolean;onOpenHistory:(view:HistoryView)=>void;onOpenOperations:()=>void;onOpenActivity:()=>void;tab:SettingsTab;onTab:(tab:SettingsTab)=>void;completionDisplay:CompletionDisplay;onCompletionDisplay:(value:CompletionDisplay)=>Promise<void>;completionDisplayError:string;onClose:()=>void;onChanged:()=>void;onSync:()=>Promise<void>;googleCalendar:ReturnType<typeof useGoogleCalendar>;inform:(text:string)=>void}){
  const [url,setUrl]=useState(''),[key,setKey]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [status,setStatus]=useState<Awaited<ReturnType<typeof syncEngine.getStatus>>|null>(null),[metadata,setMetadata]=useState<Metadata|null>(null);
  const refresh=async()=>{const next=await syncEngine.getStatus();setStatus(next);if(next.configured){setUrl(next.url);setKey(next.publishableKey);}setMetadata(await bridge<Metadata>('metadata'));onChanged();};
  useEffect(()=>{void refresh().catch(e=>setError(e.message));},[]);
  const action=async(fn:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError((e instanceof Error?e.message:String(e)).replace(/^\[SLATE_KEYCHAIN_LOCKED\]\s*/,''));}finally{try{await refresh();}catch(e){setError(e instanceof Error?e.message:String(e));}setBusy(false);}};
  const retrySecureAccess=()=>action(async()=>{const next=await syncEngine.retrySecureAccess();if(next.authenticated&&!next.secureStorageBlocked)await onSync();});
  const configure=()=>syncEngine.configure({url,publishableKey:key});
  const {language,setLanguage,error:languageError}=useLanguage();
  const tabs:[SettingsTab,string][]=[['general',tr("일반")],['calendar',tr("캘린더")],['sync',tr("동기화")],['shortcuts',tr("단축키")],['history',tr('기록')]];
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className="dialog settings-dialog" role="dialog" aria-modal="true" aria-label={tr("설정")}>
    <div className="dialog-heading"><div><div className="eyebrow">{tr("YOUR SPACE, EVERYWHERE")}</div><h2>{tr("설정")}</h2></div><button className="icon-button" aria-label={tr("설정 닫기")} onClick={onClose}><Icon name="close"/></button></div>
    <div className="settings-tabs" style={{gridTemplateColumns:`repeat(${tabs.length},minmax(0,1fr))`}} role="tablist" aria-label={tr("설정 메뉴")}>{tabs.map(([id,label])=><button key={id} type="button" role="tab" aria-selected={tab===id} className="settings-tab" onClick={()=>onTab(id)}>{label}</button>)}</div>
    <div key={tab} className="settings-tab-content" role="tabpanel">
      {tab==='general'&&<>
        <section className="settings-section language-settings"><label htmlFor="ui-language">{tr("언어")}</label><select id="ui-language" aria-label={tr("언어 선택")} value={language} onChange={e=>void setLanguage(e.target.value as typeof language)}>{LANGUAGES.map(item=><option key={item.id} value={item.id} lang={item.id}>{item.name}</option>)}</select><p className="hint">{tr("메뉴 언어만 바뀝니다. 작성한 내용은 그대로 유지됩니다.")}</p>{languageError&&<p className="inline-error" role="alert">{tr(languageError)}</p>}</section>
        <div className="local-card"><Icon name="completed" size={23}/><div><strong>{tr("인터넷 없이도 언제든")}</strong><p>{tr("모든 할 일은 이 기기의 SQLite에 먼저 저장됩니다.")}</p></div><span>LOCAL</span></div>
        <section className="settings-section"><h3>{tr("완료한 할 일 표시")}</h3><CompletionDisplayPicker value={completionDisplay} onChange={onCompletionDisplay}/>{completionDisplayError&&<p className="inline-error" role="alert">{tr(completionDisplayError)}</p>}<p className="hint">{tr("{0}로 이번 실행의 완료·삭제·D-Day 변경을 최근 순서대로 되돌립니다.",isMacHost?'⌘Z':'Ctrl+Z')}<br/>{tr("글자를 입력하는 중에는 텍스트 실행 취소가 유지됩니다.")}</p></section>
        <div className="settings-section"><h3>{tr("데이터와 백업")}</h3><p className="data-path">{metadata?.dataDirectory??tr("경로 확인 중…")}</p><button className="secondary" disabled={busy} onClick={()=>void action(async()=>{const backup=await bridge<{path:string}>('backup');inform(tr("백업 저장: {0}", backup.path));})}>{tr("SQLite 백업 만들기")}</button><p className="hint">{tr("백업은 새 파일로 저장됩니다. 원본은 유지됩니다.")}<br/>Slate {metadata?.version??(isMacHost?'0.10.46':'0.7.44')} · {isMacHost?'Mac':'Windows'}<br/><span className="developer-credit">{tr("개발자: {0}", "Ido")}</span></p></div>
      </>}
      {tab==='history'&&<><SettingsHistory counts={historyCounts} disabled={historyDisabled} onOpen={onOpenHistory} onActivity={onOpenActivity} Icon={Icon}/>{!isMacHost&&<button className="secondary settings-operations" disabled={historyDisabled} onClick={onOpenOperations}>{tr('변경 기록')} · {tr('실행 취소 / 재실행')}</button>}</>}
      {tab==='calendar'&&<><GoogleCalendarSettings calendar={googleCalendar}/><CalendarDateSettings/></>}
      {tab==='sync'&&<SyncServiceInfo status={status} calendarStatus={googleCalendar.status} onResolved={onSync}/>}
      {tab==='sync'&&hasConflictCopies&&<div className="settings-section">
        <label className="conflict-copies-option">
          <input type="checkbox" checked={showConflictCopies} onChange={event=>onShowConflictCopies(event.target.checked)}/>
          {tr('기존 충돌 사본 표시')}
        </label>
      </div>}
      {tab==='sync'&&<div className="settings-section"><p className="hint">{tr('같은 항목의 수정이 겹치면 동기화 설정에서 두 버전을 비교할 수 있습니다.')}</p><h3>{tr("온라인 저장 · 기기 간 동기화")}</h3>{status?.secureStorageBlocked?<><p className="signed-in">{tr("동기화 일시 중지")}</p><p className="hint">{tr("저장된 로그인 정보에 접근할 수 없어 자동 동기화를 중지했습니다. 할 일은 이 기기에 계속 저장됩니다.")}<br/>{tr("접근 상태를 다시 확인해도 비밀번호 확인창은 열리지 않습니다.")}</p><button disabled={busy} className="secondary" onClick={()=>void retrySecureAccess()}>{busy?tr("확인 중…"):tr("접근 상태 다시 확인")}</button></>:status?.authenticated?<><p className="signed-in">{status.email} {tr(" 계정으로 연결됨")}</p><p className="hint">{tr("변경 사항을 자동으로 보내고 다른 기기의 변경을 주기적으로 가져옵니다.")}<br/>{tr("대기 중인 변경 ")}{status.pendingCount}{tr("개")}<br/>{tr("최근 동기화: ")}{status.lastSyncedAt?new Date(status.lastSyncedAt).toLocaleString(localeTag()):tr("아직 없음")}</p><div className="button-row"><button disabled={busy} className="primary" onClick={()=>void action(onSync)}>{tr("지금 동기화")}</button><button disabled={busy} className="secondary" onClick={()=>void action(()=>syncEngine.signOut())}>{tr("로그아웃")}</button></div></>:<><p className="hint">{tr("같은 서버와 계정으로 연결하면 Windows와 Mac에서 할 일과 시간표를 공유할 수 있습니다.")}<br/>{tr("Windows에서 사용하는 프로젝트 URL과 공개 키를 입력하고 같은 계정으로 로그인하세요. 서버 준비와 연결 검증은 저장소의 Slate/docs/SYNC.md를 참고하세요. 연결 전에는 이 기기에 저장됩니다.")}</p><label>{tr("프로젝트 URL")}<input aria-label="Supabase URL" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://your-project.supabase.co"/></label><label>{tr("공개용 publishable / anon key")}<input aria-label={tr("Supabase 공개 키")} value={key} onChange={e=>setKey(e.target.value)} placeholder="sb_publishable_…" autoComplete="off"/></label><label>{tr("이메일")}<input aria-label={tr("이메일")} type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username"/></label><label>{tr("비밀번호")}<input aria-label={tr("비밀번호")} type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label><div className="button-row"><button disabled={busy||!url||!key||!email||!password} className="primary" onClick={()=>void action(async()=>{await configure();await syncEngine.signIn(email,password);setPassword('');await onSync();})}>{busy?tr("연결 중…"):tr("로그인")}</button><button disabled={busy||!url||!key||!email||!password} className="secondary" onClick={()=>void action(async()=>{await configure();const result=await syncEngine.signUp(email,password);setPassword('');inform(result.needsEmailConfirmation?tr("이메일의 가입 확인 링크를 열어 주세요."):tr("가입했습니다."));})}>{tr("회원가입")}</button></div></>}{(error||status?.lastError)&&<p className="inline-error" role="alert">{tr(error||status?.lastError||String())}</p>}</div>}
      {tab==='shortcuts'&&<><div className="shortcut-list">{SHORTCUTS.map(([keyLabel,description])=><div className="shortcut-line" key={keyLabel+description}><span>{tr(description)}</span><kbd>{tr(isMacHost?keyLabel.replaceAll('Ctrl','⌘').replaceAll('Shift','⇧').replaceAll('Backspace','⌫'):keyLabel)}</kbd></div>)}</div><p className="hint">{tr("목록 단축키는 입력란 밖에서 사용할 수 있습니다. 빠른 입력은 할 일 제목에 #태그, ##카테고리, @오늘, $30 또는 $20260908을 덧붙이면 됩니다.")}</p></>}
    </div>
  </div></div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
