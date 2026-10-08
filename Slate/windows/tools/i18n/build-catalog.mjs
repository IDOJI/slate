import fs from 'node:fs';
const keys=JSON.parse(fs.readFileSync('tools/i18n/ui-keys.json','utf8')),dictionary={},used=new Set();
for(const line of fs.readFileSync('tools/i18n/translations.txt','utf8').split(/\r?\n/)){
 if(!line.trim())continue;const [id,...values]=line.split('|'),index=Number(id);
 if(values.length!==3||!keys[index]||used.has(index))throw Error('Invalid or duplicate translation row '+id);
 used.add(index);dictionary[keys[index]]=values.map(value=>value.replaceAll('\\n','\n'));
}
if(used.size!==keys.length)throw Error('Missing translations');
Object.assign(dictionary,JSON.parse(fs.readFileSync('tools/i18n/extra.json','utf8')));
fs.writeFileSync('src/locales/ui.json',JSON.stringify(dictionary,null,2)+'\n');
console.log('Complete UI translations:',Object.keys(dictionary).length);
