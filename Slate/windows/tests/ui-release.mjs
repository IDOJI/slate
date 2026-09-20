import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const suites={v04:'ui-v04.mjs',google:'ui-google-calendar.mjs',base:'ui.mjs',v02:'ui-v02.mjs',completion:'ui-completion.mjs',category:'ui-new-category.mjs',ordering:'ui-ordering.mjs'};
const selected=process.argv.length>2?process.argv.slice(2):Object.keys(suites);
if(selected.some(name=>!suites[name]))throw new Error('Unknown UI suite');
const root=path.resolve(import.meta.dirname,'..'),run=path.join(import.meta.dirname,`ui-release-${new Date().toISOString().replace(/[:.]/g,'-')}`);
await mkdir(run,{recursive:true});const results=[];
for(const name of selected){
  process.stdout.write(`Running Windows UI suite: ${name}\n`);let output='';
  const child=spawn(process.execPath,[path.join(import.meta.dirname,suites[name])],{cwd:root,windowsHide:true,env:{...process.env,SLATE_UI_RELEASE:'release-v0.4',SLATE_EXPECTED_VERSION:'0.4.0'},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',data=>{output+=data;process.stdout.write(data);});child.stderr.on('data',data=>{output+=data;process.stderr.write(data);});
  const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});
  await writeFile(path.join(run,`${name}.log`),output);results.push({name,script:suites[name],exitCode:code});
  await writeFile(path.join(run,'results.json'),JSON.stringify({version:'0.4.0',results},null,2));
  if(code!==0){process.exitCode=1;break;}
}
process.stdout.write(`UI release logs: ${run}\n`);
