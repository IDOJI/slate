export type EntityName = 'categories' | 'sections' | 'tasks';
export interface Base { id:string; sortKey:string; createdAt:string; updatedAt:string; deletedAt:string|null }
export interface Category extends Base { name:string }
export interface Section extends Base { categoryId:string; name:string }
export interface Task extends Base { categoryId:string; sectionId:string|null; title:string; notes:string; scheduledDate:string|null; scheduledStartMinute:number|null; scheduledEndMinute:number|null; deadlineDate:string|null; ddayEnabled:boolean; completedAt:string|null }
export interface Snapshot { categories:Category[]; sections:Section[]; tasks:Task[]; manualTaskGroups?:string[] }
export type Change = {entity:EntityName; value:Category|Section|Task; before?:Category|Section|Task|null};
export type CompletionDisplay = 'hide'|'strike';
export type View = 'inbox'|'today'|'upcoming'|'dday'|'calendar'|'timetable'|'map'|'study'|'matrix'|'routines'|'attachments'|'completed'|'trash'|'recovery'|`category:${string}`;
export interface Metadata {dataDirectory:string;databasePath:string;version:string;pendingCount:number}
