export type PriorityFlag=boolean|null;
export interface PriorityValue {important:PriorityFlag;urgent:PriorityFlag}
export type QuadrantNumber=1|2|3|4;
export const UNCLASSIFIED_PRIORITY:Readonly<PriorityValue>=Object.freeze({important:null,urgent:null});
export function isPriorityValue(value:unknown):value is PriorityValue {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const item=value as Record<string,unknown>;
 return Object.keys(item).length===2&&Object.hasOwn(item,'important')&&Object.hasOwn(item,'urgent')&&[true,false,null].includes(item.important as PriorityFlag)&&[true,false,null].includes(item.urgent as PriorityFlag);
}
export function quadrantOf(value:PriorityValue):QuadrantNumber|null {
 if(!isPriorityValue(value))throw new Error('INVALID_PRIORITY');
 if(value.important===null||value.urgent===null)return null;
 return value.important?(value.urgent?1:2):(value.urgent?3:4);
}
export function priorityFor(quadrant:QuadrantNumber):PriorityValue {
 switch(quadrant){case 1:return {important:true,urgent:true};case 2:return {important:true,urgent:false};case 3:return {important:false,urgent:true};case 4:return {important:false,urgent:false};default:throw new Error('INVALID_QUADRANT');}
}
export const equalPriority=(a:PriorityValue,b:PriorityValue)=>a.important===b.important&&a.urgent===b.urgent;
