// Device-local presentation only: never stored in task data or the Keychain.
export const LANE_SPLIT_KEY='slate.timetable.laneSplit.v1';
export const MIN_LANE_SPLIT=0.2,MAX_LANE_SPLIT=0.8,DEFAULT_LANE_SPLIT=0.5;
export function clampLaneSplit(value:number){
  return Number.isFinite(value)?Math.max(MIN_LANE_SPLIT,Math.min(MAX_LANE_SPLIT,value)):DEFAULT_LANE_SPLIT;
}
export function laneSplitAt(clientX:number,left:number,width:number){
  return width>0&&Number.isFinite(width)&&Number.isFinite(left)?clampLaneSplit((clientX-left)/width):DEFAULT_LANE_SPLIT;
}
export function readLaneSplit(storage:Pick<Storage,'getItem'>){
  try{
    const saved=storage.getItem(LANE_SPLIT_KEY);
    return saved===null||!saved.trim()?DEFAULT_LANE_SPLIT:clampLaneSplit(Number(saved));
  }catch{return DEFAULT_LANE_SPLIT;}
}
export function saveLaneSplit(storage:Pick<Storage,'setItem'>,value:number){
  try{storage.setItem(LANE_SPLIT_KEY,String(clampLaneSplit(value)));}catch{/* The current layout still works when storage is unavailable. */}
}
export function laneBounds(split:number,google=false){
  const ratio=clampLaneSplit(split);
  return google?{left:0,width:ratio}:{left:ratio,width:1-ratio};
}
export function laneContains(x:number,left:number,width:number,split:number,google=false){
  if(!Number.isFinite(x)||width<=0||!Number.isFinite(width))return false;
  const lane=laneBounds(split,google),start=left+width*lane.left,end=start+width*lane.width;
  return x>=start&&x<=end;
}
