export const PRIORITY_TAGS=[
 {id:'urgent-important',tag:'급O중O',urgent:true,important:true,title:'지금 하기',description:'긴급하고 중요한 일',color:'#c04b56'},
 {id:'not-urgent-important',tag:'급X중O',urgent:false,important:true,title:'일정 잡기',description:'급하지 않지만 중요한 일',color:'#347bb1'},
 {id:'urgent-not-important',tag:'급O중X',urgent:true,important:false,title:'위임 검토',description:'긴급하지만 중요도가 낮은 일',color:'#a77a25'},
 {id:'not-urgent-not-important',tag:'급X중X',urgent:false,important:false,title:'나중에 검토',description:'급하지 않고 중요도가 낮은 일',color:'#6d7a81'},
] as const;
export type PriorityId=typeof PRIORITY_TAGS[number]['id'];
// Existing priority tags are read-only compatibility input, never new task tags.
export const DEFAULT_TAGS:string[]=[];
