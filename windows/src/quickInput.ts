import {isLegacyProject} from './projectLifecycle';
import {tagName,uniqueTags} from './tagNames';
import {addDays,dateKey} from './domain';
import type {Category} from './types';

export type QuickInputKind='category'|'tag'|'scheduled'|'dday';
export interface QuickInputToken {start:number;end:number;raw:string;kind:QuickInputKind}
export interface QuickInputResult {
  title:string;categoryId:string|null;newCategoryName:string|null;scheduledDate:string|null;deadlineDate:string|null;
  ddayEnabled:boolean;tags:string[];tokens:QuickInputToken[];errors:string[];
}
export interface CaretToken {start:number;end:number;prefix:'#'|'##'|'@'|'$';query:string}
const isSpace=(value:string|undefined)=>value===undefined||/\s/u.test(value);
const isPrefix=(value:string|undefined):value is '#'|'@'|'$'=>value==='#'||value==='@'||value==='$';
const isLiteralEscape=(text:string,start:number)=>{
  if(text[start]!=='\\')return false;
  let end=start+1;while(text[end]==='\\')end++;
  return isPrefix(text[end]);
};
const plainEnd=(text:string,start:number)=>{let end=start;while(end<text.length&&!isSpace(text[end]))end++;return end;};
function quotedCategory(text:string,start:number,prefixLength=2){
  let end=start+prefixLength+1,name='',closed=false;
  while(end<text.length){
    if(text[end]==='\\'&&(text[end+1]==='"'||text[end+1]==='\\')){name+=text[end+1];end+=2;continue;}
    if(text[end]==='"'){end++;closed=true;break;}
    name+=text[end++];
  }
  let id:string|null=null;
  if(closed&&text[end]==='['){
    const close=text.indexOf(']',end+1);
    if(close>=0){id=text.slice(end+1,close);end=close+1;}
    else return {end:plainEnd(text,end),name,id,valid:false};
  }
  const valid=closed&&isSpace(text[end]);
  return {end:valid?end:plainEnd(text,end),name,id,valid};
}

// Store a stable identity in the rare case of duplicate display names.
// Quoting also keeps spaces and literal marker characters inside a name.
export function categoryInputToken(category:Category,categories:Category[]):string{
  const duplicates=categories.filter(c=>!c.deletedAt&&c.name===category.name).length>1;
  const quoted=`##"${category.name.replace(/\\/g,'\\\\').replace(/"/g,'\\"')}"`;
  if(duplicates)return `${quoted}[${category.id}]`;
  return /^[^\s"\\\[\]]+$/u.test(category.name)?`##${category.name}`:quoted;
}

export function quickInputTokenAtCaret(text:string,caret:number):CaretToken|null{
  if(caret<0||caret>text.length)return null;
  for(let start=0;start<text.length;start++){
    if(start>0&&!isSpace(text[start-1]))continue;
    if(isLiteralEscape(text,start)){start=plainEnd(text,start)-1;continue;}
    const prefix=text[start];if(!isPrefix(prefix))continue;
    const category=prefix==='#'&&text[start+1]==='#',marker=category?'##':prefix,quoted=category&&text[start+2]==='"';
    const end=quoted?quotedCategory(text,start).end:plainEnd(text,start);
    if(caret>start&&caret<=end){
      let query=text.slice(start+marker.length,caret);
      if(quoted)query=query.slice(1).replace(/"(?:\[[^\]]*\]?)?$/u,'').replace(/\\(["\\])/g,'$1');
      return {start,end,prefix:marker,query};
    }
    start=end-1;
  }
  return null;
}

function validDate(raw:string):string|null{
  const normalized=/^\d{8}$/.test(raw)?`${raw.slice(0,4)}-${raw.slice(4,6)}-${raw.slice(6)}`:raw;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(normalized))return null;
  const [year,month,day]=normalized.split('-').map(Number);
  if(year<1000||year>9999||month<1||month>12||day<1||day>31)return null;
  const date=new Date(year,month-1,day,12);
  return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day?normalized:null;
}
function offsetDate(today:string,count:string):string|null{
  if(!/^\d+$/.test(count)||!validDate(today))return null;
  const days=Number(count);if(!Number.isSafeInteger(days))return null;
  return validDate(addDays(today,days));
}
function scheduledDate(value:string,today:string):string|null{
  const relative:Record<string,number>={'오늘':0,'내일':1,'모레':2,today:0,tomorrow:1,aftertomorrow:2,'今日':0,'明日':1,'明後日':2,'今天':0,'明天':1,'后天':2,'後天':2};
  value=value.toLocaleLowerCase();
  if(value in relative)return offsetDate(today,String(relative[value]));
  if(/^\+\d+$/.test(value))return offsetDate(today,value.slice(1));
  return validDate(value);
}

function removeMetadata(text:string,tokens:QuickInputToken[],literalEscapes:number[]):string{
  const ranges=tokens.map(token=>{
    let start=token.start,end=token.end;
    while(start>0&&isSpace(text[start-1]))start--;
    while(end<text.length&&isSpace(text[end]))end++;
    return {start,end,replacement:' '};
  });
  for(const start of literalEscapes)ranges.push({start,end:start+1,replacement:''});
  ranges.sort((a,b)=>a.start-b.start);
  let title='',cursor=0;
  for(const range of ranges){
    if(range.end<=cursor)continue;
    if(range.start>=cursor)title+=text.slice(cursor,range.start)+range.replacement;
    cursor=range.end;
  }
  return (title+text.slice(cursor)).trim();
}

/** A failed directive stays in the title, and errors block creation in the UI. */
export function parseQuickInput(text:string,categories:Category[],today=dateKey()):QuickInputResult{
  const result:QuickInputResult={title:text.trim(),categoryId:null,newCategoryName:null,scheduledDate:null,deadlineDate:null,ddayEnabled:false,tags:[],tokens:[],errors:[]};
  const live=categories.filter(c=>!c.deletedAt&&!isLegacyProject(c)),seen=new Set<QuickInputKind>(),literalEscapes:number[]=[];
  for(let start=0;start<text.length;start++){
    if(start>0&&!isSpace(text[start-1]))continue;
    if(isLiteralEscape(text,start)){literalEscapes.push(start);start=plainEnd(text,start)-1;continue;}
    const prefix=text[start];if(!isPrefix(prefix))continue;
    const kind:QuickInputKind=prefix==='#'?(text[start+1]==='#'?'category':'tag'):prefix==='@'?'scheduled':'dday';
    let end=plainEnd(text,start),value:string|null=null,newCategoryName:string|null=null,error='';
    if(kind==='tag'){value=tagName(text.slice(start+1,end));if(!value)error='태그는 공백 없이 글자·숫자·밑줄·하이픈으로 1~64자까지 입력해 주세요.';}else if(kind==='category'){
      let matches:Category[]=[],name='',explicitId:string|null=null;
      if(text[start+2]==='"'){
        const quoted=quotedCategory(text,start);end=quoted.end;
        name=quoted.name;explicitId=quoted.id;
        if(!quoted.valid)error='카테고리의 큰따옴표와 표기를 확인해 주세요.';
        else matches=live.filter(c=>quoted.id!==null?c.id===quoted.id:c.name===quoted.name.trim());
      }else{
        const tail=text.slice(start+2);
        // Exact names with spaces are accepted; autocomplete inserts quotes.
        const names=live.filter(c=>c.name&&tail.startsWith(c.name)&&isSpace(tail[c.name.length]));
        const longest=names.reduce((length,c)=>Math.max(length,c.name.length),0);
        if(longest){matches=names.filter(c=>c.name.length===longest);end=start+2+longest;}
        name=text.slice(start+2,end);
        if(/["\\\[\]]/u.test(name))error='공백이나 특수 표기가 있는 카테고리는 ##"카테고리 이름"으로 입력해 주세요.';
      }
      if(!error&&(!name.trim()||name.trim().length>120||/\p{Cc}/u.test(name)))error='카테고리 이름은 제어문자 없이 1~120자로 입력해 주세요.';
      if(!error){
        if(matches.length===1)value=matches[0].id;
        else if(matches.length>1)error='이름이 같은 카테고리가 여러 개예요. 목록에서 카테고리를 선택해 주세요.';
        else if(explicitId!==null)error='선택한 카테고리를 찾을 수 없어요. ## 목록에서 다시 선택해 주세요.';
        else newCategoryName=name.trim();
      }
    }else{
      const body=text.slice(start+1,end);
      value=prefix==='@'?scheduledDate(body,today):/^\d{8}$/.test(body)||body.includes('-')?validDate(body):offsetDate(today,body);
      if(!value)error=prefix==='@'?'날짜는 @오늘, @내일, @모레 또는 @YYYYMMDD로 입력해 주세요.':'D-Day는 $30 또는 실제 날짜 $YYYYMMDD로 입력해 주세요.';
    }
    if(kind!=='tag'&&seen.has(kind))error=kind==='category'?'카테고리는 한 개만 지정할 수 있어요.':kind==='scheduled'?'예정일은 한 개만 지정할 수 있어요.':'D-Day는 한 개만 지정할 수 있어요.';
    seen.add(kind);
    if(error)result.errors.push(error);
    else if(value!==null||newCategoryName!==null){
      if(kind==='tag'&&value)result.tags=uniqueTags([...result.tags,value]);
      if(kind==='category'){result.categoryId=value;result.newCategoryName=newCategoryName;}
      if(kind==='scheduled')result.scheduledDate=value;
      if(kind==='dday'){result.deadlineDate=value;result.ddayEnabled=true;}
      result.tokens.push({start,end,raw:text.slice(start,end),kind});
    }
    start=end-1;
  }
  result.title=removeMetadata(text,result.tokens,literalEscapes);
  if(result.title.length>500)result.errors.push('할 일 제목은 500자까지 입력할 수 있어요.');
  return result;
}
