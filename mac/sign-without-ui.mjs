// Never unlock a keychain, change an ACL, or fall back to interactive signing.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';

const args=process.argv.slice(2);
const checkOnly=args.length===1&&args[0]==='--check-session-only';
if(!checkOnly&&(args.length!==2||!/^([a-f0-9]{40})$/i.test(args[0])||
  !path.isAbsolute(args[1])||!(/\.(app|xpc)$/.test(args[1])))){
  throw Error('Usage: node sign-without-ui.mjs <certificate SHA-1> <absolute bundle path>');
}
if(process.platform!=='darwin'||!process.getuid?.()||process.getuid()!==process.geteuid()){
  throw Error('Run as the current macOS user, without sudo.');
}
if(!checkOnly&&(!fs.lstatSync(args[1]).isDirectory()||fs.lstatSync(args[1]).isSymbolicLink())){
  throw Error('The signing target must be an existing bundle directory.');
}
const root=import.meta.dirname;
const jobs=path.join(root,'.build','sign-jobs');fs.mkdirSync(jobs,{recursive:true});
const stage=fs.mkdtempSync(path.join(jobs,'once-'));fs.chmodSync(stage,0o700);
const runner=path.join(stage,'preflight');
const exec=(file,argv)=>spawnSync(file,argv,{encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
const compiled=exec('/usr/bin/clang',['-fobjc-arc','-Wno-deprecated-declarations','-mmacosx-version-min=13.0',
  '-framework','Foundation','-framework','Security',path.join(root,'native','SlateSigningPreflight.m'),'-o',runner]);
if(compiled.status!==0)throw Error('No-prompt signing guard compilation failed: '+compiled.stderr);
const keychain=path.join(os.homedir(),'Library','Keychains','login.keychain-db');
const checked=exec(runner,checkOnly?['--check-session-only']:[args[0],keychain]);
if(checked.status!==0)throw Error('Signing preflight failed; no signer or authentication request: '+checked.stderr);
process.stdout.write(checked.stdout);
if(!checkOnly){
  // Preserve the existing login session. Do not move to user/Background: its
  // keychain is locked independently. Preflight disables its own UI and checks
  // prior authorization; it does not change codesign or grant access to it.
  const signed=exec('/usr/bin/codesign',['--force','--sign',args[0],'--keychain',keychain,
    '--options','runtime','--timestamp=none',args[1]]);
  if(signed.status!==0)throw Error('Signing failed; no automatic retry: '+signed.stderr);
  console.log('Signed with existing authorization in the login session.');
}
