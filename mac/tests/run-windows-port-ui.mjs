// Reuse the upstream Windows UI assertions through an isolated Mac bridge.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
const windows=path.resolve(import.meta.dirname,'../../windows');
const suites=process.argv.slice(2);
if(!suites.length)throw Error('Pass exact upstream test filenames');
let failed=0;
for(const suite of suites){
 if(!/^ui-[a-z0-9-]+\.mjs$/.test(suite))throw Error('Invalid suite');
 let source=await readFile(path.join(windows,'tests',suite),'utf8');
 source=source.replaceAll("'./native-ui-harness.mjs'","'../../mac/tests/isolated-shared-ui-harness.mjs'").replaceAll('Control+','Meta+').replace(/version,\s*'0\.6\.\d+'/g,"version,'0.6.160'");
 if(suite==='ui-navigation-order.mjs')source=source.replaceAll("'Control'","'Meta'").replaceAll("'Control+","'Meta+");
 if(suite==='ui-navigation-order.mjs'||suite==='ui-global-navigation.mjs')source=source.replaceAll('Ctrl+','⌘+');
 source=source.replace(/await p\.evaluate\(\(\)=>\{window\.testBridge=\(method,args=\{\}\)=>new Promise\(.*?;\}\);\}\);/g,'await p.evaluate(()=>{window.testBridge=(method,args={})=>window.__isolatedFixtureRPC(method,args);});');
 source=source.replace("url.startsWith('https://slate.local/')","url.startsWith(new URL(p.url()).origin+'/')").replaceAll("window.chrome.webview.addEventListener('message'","window.addEventListener('slate-test-response'").replaceAll("p.url().includes('slate.local')","p.url().includes('127.0.0.1')");
 if(suite==='ui-pdf-attachment-preview.mjs')source=source.replace("path.resolve('tests/pdf-preview-fixtures.py')","path.resolve('../mac/tests/pdf-preview-fixtures.py')");
 source=source.replaceAll("name:'카테고리',exact:true","name:'내 영역',exact:true").replaceAll(' 섹션 접기',' 목록 접기').replaceAll(' 섹션 펼치기',' 목록 펼치기').replaceAll('^미분류','^분류 대기').replaceAll("'미분류 할 일이 없습니다.'","'분류 대기 할 일이 없습니다.'").replaceAll("p.url().startsWith('https://slate.local')","p.url().startsWith('http://127.0.0.1:')");
 const temp=path.join(windows,'tests','browser-port-'+suite);await writeFile(temp,source);
 const code=await new Promise(resolve=>{const p=spawn(process.execPath,[temp],{cwd:windows,env:{...process.env,SLATE_UI_RELEASE:'release-v0.6.160'},stdio:'inherit'});p.on('exit',resolve);});
 process.stdout.write('SUITE '+suite+' '+(code===0?'PASS':'FAIL')+'\n');if(code!==0)failed++;
}
if(failed)process.exitCode=1;
