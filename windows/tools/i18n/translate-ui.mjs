import fs from 'node:fs';
import ts from 'typescript';

// One-time source migration: translate only authored UI strings, never user data.
const korean=/[가-힣]/u;
const messages=new Set(JSON.parse(fs.readFileSync('tools/i18n/ui-keys.json','utf8')));
const normalize=value=>value.trim().replace(/\s+/g,' ');
for(const file of fs.readdirSync('src').filter(name=>name.endsWith('.tsx'))){
 const path='src/'+file,text=fs.readFileSync(path,'utf8'),root=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const edits=[];
 const call=(key,args=[])=>`t(${JSON.stringify(key)}${args.length?', '+args.join(', '):''})`;
 const visit=(node,list)=>{
  if(ts.isCallExpression(node)&&['t','tr'].includes(node.expression.getText(root)))return;
  if(ts.isTemplateExpression(node)){
   let key=node.head.text;node.templateSpans.forEach((span,i)=>key+='{'+i+'}'+span.literal.text);
   if(korean.test(key)){
    const args=node.templateSpans.map(span=>{const local=[];visit(span.expression,local);return apply(span.expression.getText(root),local,span.expression.getStart(root));});
    messages.add(normalize(key));list.push({start:node.getStart(root),end:node.end,value:call(key,args)});return;
   }
  }
  if(ts.isJsxText(node)&&korean.test(node.text)){
   const lines=node.text.replace(/\t/g,' ').split(/\r?\n/),parts=lines.map((line,i)=>{if(i)line=line.trimStart();if(i<lines.length-1)line=line.trimEnd();return line;}).filter(Boolean);
   const value=parts.join(' ');messages.add(normalize(value));list.push({start:node.getStart(root),end:node.end,value:'{'+call(value)+'}'});return;
  }
  if((ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))&&korean.test(node.text)){
   if(ts.isLiteralTypeNode(node.parent)||ts.isImportDeclaration(node.parent))return;
   // @ commands are valid canonical input tokens; they are not UI labels.
   if(node.parent&&ts.isPropertyAssignment(node.parent)&&node.parent.name.getText(root)==='insert')return;
   messages.add(normalize(node.text));const expression=call(node.text);
   list.push({start:node.getStart(root),end:node.end,value:ts.isJsxAttribute(node.parent)?'{'+expression+'}':expression});return;
  }
  if(ts.isStringLiteral(node)&&node.text==='ko-KR'&&ts.isCallExpression(node.parent)&&ts.isPropertyAccessExpression(node.parent.expression)&&/^toLocale/.test(node.parent.expression.name.text)){
   list.push({start:node.getStart(root),end:node.end,value:'localeTag()'});return;
  }
  ts.forEachChild(node,child=>visit(child,list));
 };
 function apply(source,changes,offset=0){for(const change of changes.sort((a,b)=>b.start-a.start))source=source.slice(0,change.start-offset)+change.value+source.slice(change.end-offset);return source;}
 visit(root,edits);
 if(edits.length){const result=apply(text,edits);fs.writeFileSync(path,`import {t,localeTag} from './i18n';\n`+result);}
}
fs.writeFileSync('tools/i18n/ui-keys.json',JSON.stringify([...messages],null,2)+'\n');
