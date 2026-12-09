/** Visual grouping only; the category name, ID and ownership are never rewritten. */
export function categoryFamilyKey(name:string):string{
 return name.normalize('NFKC').trim().split(/[_/\s]+/u)[0].toLocaleLowerCase('en-US')||'inbox';
}

const backgrounds=['#dff1e4','#fff0cb','#f8dfeb','#daf0f0','#ece3fb','#e2ebf7'];
export function categoryFamilyStyle(name:string){
 const family=categoryFamilyKey(name);
 let backgroundColor:string;
 if(family==='업무'||family==='work')backgroundColor='#dfeaff';
 else if(family==='개인'||family==='personal')backgroundColor='#ffe6d7';
 else if(['phd','공부','study'].includes(family))backgroundColor='#ece3fb';
 else if(['inbox','수집함'].includes(family))backgroundColor='#e7edf3';
 else{let hash=0;for(const letter of family)hash=(Math.imul(hash,31)+letter.codePointAt(0)!)>>>0;backgroundColor=backgrounds[hash%backgrounds.length];}
 return {backgroundColor,color:'#263345',colorScheme:'light' as const};
}
