import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {createLanguageSettings} from '../src/i18n';
import {parseQuickInput} from '../src/quickInput';
import catalog from '../src/locales/ui.json';
const deferred=()=>{let resolve!:(value?:any)=>void,reject!:(error:Error)=>void;const promise=new Promise<any>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const turn=()=>new Promise<void>(resolve=>setImmediate(resolve));

test('a choice made while saved language loads wins and writes flush in order',async()=>{
 const read=deferred(),writes:{value:string;gate:ReturnType<typeof deferred>}[]=[],applied:string[]=[];
 const settings=createLanguageSettings({read:()=>read.promise,write:value=>{const gate=deferred();writes.push({value,gate});return gate.promise;},apply:value=>applied.push(value)});
 void settings.initialize();void settings.setLanguage('en');void settings.setLanguage('ja');read.resolve('zh-CN');await turn();
 assert.equal(settings.getState().language,'ja');assert.deepEqual(writes.map(w=>w.value),['en']);
 let flushed=false;const flush=settings.flush().then(()=>{flushed=true;});assert.equal(flushed,false);
 writes[0].gate.resolve();await turn();assert.deepEqual(writes.map(w=>w.value),['en','ja']);assert.equal(flushed,false);
 writes[1].gate.resolve();await flush;assert.equal(flushed,true);assert.deepEqual(applied,['en','ja']);
});
test('failed latest write restores durable language while stale failures preserve new choice',async()=>{
 const gates:ReturnType<typeof deferred>[]=[];
 const settings=createLanguageSettings({read:async()=> 'zh-CN',write:()=>{const gate=deferred();gates.push(gate);return gate.promise;},apply:()=>{}});
 await settings.initialize();void settings.setLanguage('en');void settings.setLanguage('ja');await turn();gates[0].reject(new Error('write failed'));await turn();
 assert.deepEqual(settings.getState(),{language:'ja',error:''});gates[1].reject(new Error('write failed'));await settings.flush();assert.equal(settings.getState().language,'zh-CN');assert.ok(settings.getState().error);
});
test('invalid stored language defaults to Korean without rewriting user settings',async()=>{
 let writes=0;const settings=createLanguageSettings({read:async()=> 'unsupported',write:async()=>{writes++;},apply:()=>{}});
 await settings.initialize();assert.equal(settings.getState().language,'ko');assert.equal(writes,0);
});
test('all three translations preserve placeholders and authored UI calls have catalog entries',()=>{
 const placeholders=(value:string)=>[...value.matchAll(/\{(\d+)\}/g)].map(m=>m[1]).sort();
 for(const [source,translations] of Object.entries(catalog)){
  assert.equal(translations.length,3,source);
  for(const text of translations){assert.ok(text.trim(),source);assert.deepEqual(placeholders(text),placeholders(source),source);}
 }
 const src=path.resolve('src');
 for(const name of fs.readdirSync(src).filter(name=>name.endsWith('.tsx'))){
  const file=ts.createSourceFile(name,fs.readFileSync(path.join(src,name),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const visit=(node:ts.Node)=>{if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='tr'&&node.arguments[0]&&ts.isStringLiteral(node.arguments[0])){
   const key=node.arguments[0].text.trim().replace(/\s+/g,' ');assert.ok(Object.hasOwn(catalog,key),`${name}: ${key}`);
  }ts.forEachChild(node,visit);};visit(file);
 }
});
test('relative date commands in every language preserve user titles and category names',()=>{
 const categories=[{id:'cat',name:'今天 今日 오늘 Settings',color:'#123456',sortKey:'1',createdAt:'x',updatedAt:'x',deletedAt:null}];
 const aliases=[['today','오늘','今日','今天'],['tomorrow','내일','明日','明天'],['aftertomorrow','모레','明後日','后天']];
 for(const [offset,tokens] of aliases.entries())for(const token of tokens){
  const result=parseQuickInput(`今日 오늘 今天 Settings ##"${categories[0].name}" @${token}`,categories,'2026-10-08');
  assert.equal(result.title,'今日 오늘 今天 Settings');assert.equal(result.categoryId,'cat');assert.equal(result.scheduledDate,`2026-10-${8+offset<10?'0':''}${8+offset}`);assert.deepEqual(result.errors,[]);
 }
 assert.equal(parseQuickInput('English @TODAY',categories,'2026-10-08').scheduledDate,'2026-10-08');
});
