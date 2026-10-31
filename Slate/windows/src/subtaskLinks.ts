export type SubtaskTextPart={text:string;href?:string};
export function subtaskLinks(title:string):SubtaskTextPart[]{
 const parts:SubtaskTextPart[]=[],pattern=/\b(?:https?:\/\/|www\.)[^\s<>"`]+/giu;let offset=0;
 for(const match of title.matchAll(pattern)){
  let text=match[0].replace(/[.,!?;:]+$/u,'');
  for(const [open,close] of [['(',')'],['[',']'],['{','}']])while(text.endsWith(close)&&text.split(close).length>text.split(open).length)text=text.slice(0,-1);
  try{
   const url=new URL(/^www\./i.test(text)?'https://'+text:text);
   if(!['https:','http:'].includes(url.protocol)||!url.hostname||url.username||url.password||text.includes('\\'))continue;
   if(match.index!>offset)parts.push({text:title.slice(offset,match.index)});
   parts.push({text,href:url.href});offset=match.index!+text.length;
  }catch{/* Keep malformed addresses as ordinary editable text. */}
 }
 if(offset<title.length)parts.push({text:title.slice(offset)});
 return parts.length?parts:[{text:title}];
}
