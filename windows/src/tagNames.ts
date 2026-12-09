/** Unicode tags share one stable, locale-independent identity. */
export function tagName(value:string):string|null{
 const name=value.replace(/^#/,'').normalize('NFC');
 return /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]{0,63}$/u.test(name)?name:null;
}
export const tagIdentity=(name:string)=>name.normalize('NFC').toLowerCase();
export function uniqueTags(values:readonly string[]):string[]{
 const seen=new Set<string>(),tags:string[]=[];
 for(const value of values){const name=tagName(value);if(!name)continue;const id=tagIdentity(name);if(!seen.has(id)){seen.add(id);tags.push(name);}}
 return tags;
}
