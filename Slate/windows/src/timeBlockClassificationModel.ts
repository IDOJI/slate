import {parseQuickInput} from './quickInput';
import type {Category} from './types';
import {normalizeOrganizationName} from './organizationModel';
export function timeBlockProjectKey(title:string,categoryId:string,categories:Category[],today:string){const parsed=parseQuickInput(title,categories,today);return parsed.newCategoryName?'new:'+normalizeOrganizationName(parsed.newCategoryName):'id:'+(parsed.categoryId??categoryId);}
/** A previewed new project may arrive from sync before submission. */
export function timeBlockProjectMatches(expected:string|null|undefined,title:string,categoryId:string,categories:Category[],today:string){const actual=timeBlockProjectKey(title,categoryId,categories,today);if(expected===actual)return true;if(!expected?.startsWith('new:')||!actual.startsWith('id:'))return false;const row=categories.find(category=>category.id===actual.slice(3)&&!category.deletedAt);return !!row&&normalizeOrganizationName(row.name)===expected.slice(4);}

/** A picker choice supersedes only category metadata; date/D-Day commands and literal escapes survive. */
export function withoutCategoryDirectives(text:string,categories:Category[],today:string):string{
 const tokens=parseQuickInput(text,categories,today).tokens.filter(token=>token.kind==='category');
 let value='',cursor=0;
 for(const token of tokens){let start=token.start,end=token.end;while(start>0&&/\s/u.test(text[start-1]))start--;while(end<text.length&&/\s/u.test(text[end]))end++;if(start>=cursor)value+=text.slice(cursor,start)+' ';cursor=Math.max(cursor,end);}
 return tokens.length?(value+text.slice(cursor)).trim():text;
}
