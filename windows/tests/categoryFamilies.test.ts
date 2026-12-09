import assert from 'node:assert/strict';
import test from 'node:test';
import {categoryFamilyKey,categoryFamilyStyle} from '../src/categoryFamilies';
import {contrastRatio} from '../src/themeCatalog';

test('Parent categories and prefixed children share a visual family without changing their names',()=>{
 for(const names of [['업무','업무_기타','업무_스킨메드',' 업무 / 다림 '],['개인','개인_기타','개인 여행'],['PhD','phd_JP','ＰｈＤ／Research']]){
  const original=[...names];assert.equal(new Set(names.map(categoryFamilyKey)).size,1);assert.equal(new Set(names.map(name=>categoryFamilyStyle(name).backgroundColor)).size,1);assert.deepEqual(names,original);
 }
 assert.notEqual(categoryFamilyStyle('업무').backgroundColor,categoryFamilyStyle('개인').backgroundColor);
 assert.deepEqual(categoryFamilyStyle('Project_A'),categoryFamilyStyle('Project_B'));
 assert.deepEqual(categoryFamilyStyle('Project_A'),categoryFamilyStyle('Project_A'));
});

test('Every family background keeps dark text readable independently of the active theme',()=>{
 for(const name of ['업무','개인','PhD','Inbox','테스트',...Array.from({length:30},(_,i)=>`Family${i}_Child`)]){
  const style=categoryFamilyStyle(name);assert(contrastRatio(style.color,style.backgroundColor)>=4.5,name);assert.equal(style.colorScheme,'light');
 }
 assert.deepEqual(categoryFamilyStyle(''),categoryFamilyStyle('Inbox'));
});
