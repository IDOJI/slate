import assert from 'node:assert/strict';
import test from 'node:test';
import {categoryInputToken,parseQuickInput,quickInputTokenAtCaret} from '../src/quickInput';
import type {Category} from '../src/types';

const today='2026-09-11';
const category=(id:string,name:string,deletedAt:string|null=null):Category=>({id,name,sortKey:id,createdAt:today,updatedAt:today,deletedAt});
const categories=[category('inbox','수집함'),category('phd','박사과정'),category('project','연구 프로젝트'),category('research','연구'),category('retired','지난 카테고리',today)];
const parse=(text:string)=>parseQuickInput(text,categories,today);

test('user example assigns category and date while saving only the task title',()=>{
  const result=parse('교재 챕터1까지 공부 ##박사과정 @오늘 ');
  assert.equal(result.title,'교재 챕터1까지 공부');
  assert.equal(result.categoryId,'phd');
  assert.equal(result.newCategoryName,null);
  assert.equal(result.scheduledDate,today);
  assert.equal(result.deadlineDate,null);
  assert.equal(result.ddayEnabled,false);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.tokens.map(t=>[t.kind,t.raw]),[['category','##박사과정'],['scheduled','@오늘']]);
});

test('all three directives are independent of order and surrounding title text',()=>{
  const result=parse('$30 공부 ##박사과정 마치기 @오늘');
  assert.equal(result.title,'공부 마치기');
  assert.equal(result.categoryId,'phd');
  assert.equal(result.scheduledDate,today);
  assert.equal(result.deadlineDate,'2026-10-11');
  assert.equal(result.ddayEnabled,true);
  assert.deepEqual(result.errors,[]);
});

test('D-Day accepts offsets including zero and absolute dates in the past or future',()=>{
  for(const [input,date] of [['$0',today],['$30','2026-10-11'],['$20260908','2026-09-08'],['$2026-12-31','2026-12-31'],['$20280229','2028-02-29']]){
    const result=parse(`시험 ${input}`);
    assert.equal(result.deadlineDate,date,input);
    assert.equal(result.ddayEnabled,true,input);
    assert.equal(result.title,'시험');
    assert.deepEqual(result.errors,[]);
  }
});

test('schedule supports Korean relative dates, exact dates, and positive offsets',()=>{
  for(const [input,date] of [['@오늘',today],['@내일','2026-09-12'],['@모레','2026-09-13'],['@20260908','2026-09-08'],['@2026-12-31','2026-12-31'],['@+30','2026-10-11']]){
    const result=parse(`공부 ${input}`);
    assert.equal(result.scheduledDate,date,input);
    assert.equal(result.deadlineDate,null);
    assert.equal(result.ddayEnabled,false);
    assert.deepEqual(result.errors,[]);
  }
});

test('relative arithmetic remains local-calendar based through DST and year changes',()=>{
  const previous=process.env.TZ;
  try{
    process.env.TZ='America/New_York';
    assert.equal(parseQuickInput('행사 $2',categories,'2026-03-07').deadlineDate,'2026-03-09');
    assert.equal(parseQuickInput('행사 @모레',categories,'2026-10-31').scheduledDate,'2026-11-02');
    assert.equal(parseQuickInput('행사 $1',categories,'2026-12-31').deadlineDate,'2027-01-01');
  }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});

test('eight digit numbers always mean calendar dates and invalid inputs remain recoverable',()=>{
  for(const input of ['$20260229','$20261301','$20260931','$00000030','$-3','$1.5','$9999999','$9007199254740992','$','$tomorrow','@20260229','@2026-9-11','@어제','@']){
    const result=parse(`할 일 ${input}`);
    assert.equal(result.title,`할 일 ${input}`,input);
    assert.equal(result.deadlineDate,null,input);
    assert.equal(result.scheduledDate,null,input);
    assert.equal(result.ddayEnabled,false,input);
    assert.equal(result.tokens.length,0,input);
    assert.equal(result.errors.length,1,input);
  }
});

test('quoted names and longest exact existing names allow category names with spaces',()=>{
  assert.equal(parse('공부 ##"연구 프로젝트" @오늘').categoryId,'project');
  assert.equal(parse('공부 ##연구 프로젝트 @오늘').categoryId,'project');
  assert.equal(parse('공부 ##연구 프로젝트 @오늘').title,'공부');
  assert.equal(parse('공부 ##연구 프로젝트X').categoryId,'research');
  assert.equal(parse('공부 ##연구 프로젝트X').title,'공부 프로젝트X');
  assert.equal(categoryInputToken(categories[1],categories),'##박사과정');
  assert.equal(categoryInputToken(categories[2],categories),'##"연구 프로젝트"');
});

test('quoted category names roundtrip quote, slash and marker characters',()=>{
  const names=['실험 "A"','백\\슬래시','@오늘 #공부 $30','괄호[항목]'];
  const rows=names.map((name,i)=>category(String(i),name));
  for(const row of rows){
    const token=categoryInputToken(row,rows),result=parseQuickInput(`준비 ${token}`,rows,today);
    assert.equal(result.categoryId,row.id,token);
    assert.equal(result.title,'준비',token);
    assert.deepEqual(result.errors,[],token);
  }
});

test('malformed category directives and missing explicit identities remain in the text with errors',()=>{
  for(const input of ['##"연구 프로젝트','##"연구"oops','##"연구"[missing]','##"지난 카테고리"[retired]','##연구[missing]','##']){
    const result=parse(`공부 ${input}`);
    assert.equal(result.categoryId,null,input);
    assert.equal(result.newCategoryName,null,input);
    assert.equal(result.title,`공부 ${input}`,input);
    assert.equal(result.errors.length,1,input);
  }
});

test('unknown names plan a new category while stripping metadata and preserving other directives',()=>{
  for(const [input,name] of [['##없는카테고리','없는카테고리'],['##"새 카테고리"','새 카테고리'],['##"  새 카테고리  "','새 카테고리'],['##"지난 카테고리"','지난 카테고리']]){
    const result=parse(`교재 공부 ${input} @오늘 $30`);
    assert.equal(result.categoryId,null,input);
    assert.equal(result.newCategoryName,name,input);
    assert.equal(result.title,'교재 공부');
    assert.equal(result.scheduledDate,today);
    assert.equal(result.deadlineDate,'2026-10-11');
    assert.equal(result.ddayEnabled,true);
    assert.equal(result.tokens.length,3);
    assert.deepEqual(result.errors,[],input);
  }
  assert.equal(parse('공부 ##" 박사과정 "').categoryId,'phd');
  assert.equal(parse('공부 ##" 박사과정 "').newCategoryName,null);
});

test('new category names accept 120 characters and reject empty, control and malformed names',()=>{
  const name='가'.repeat(120),valid=parse(`공부 ##${name}`);
  assert.equal(valid.newCategoryName,name);
  assert.deepEqual(valid.errors,[]);
  for(const input of ['##""','##"   "',`##${name}나`,'##"새\t이름"','##"새\n이름"','##"이름\u0000"','##"이름\u007f"','##"이름\u0085"','##새"이름','##새\\이름','##새[이름]','##"새 이름"[]']){
    const result=parse(`공부 ${input}`);
    assert.equal(result.newCategoryName,null,input);
    assert.equal(result.categoryId,null,input);
    assert.equal(result.title,`공부 ${input}`,input);
    assert.equal(result.errors.length,1,input);
  }
});

test('new category plans never override a preceding category directive or resolve duplicate names',()=>{
  const result=parse('공부 ##새분류 ##다른분류');
  assert.equal(result.newCategoryName,'새분류');
  assert.equal(result.errors.length,1);
  assert.equal(result.title,'공부 ##다른분류');
  const rows=[category('first','중복'),category('second','중복')];
  const duplicate=parseQuickInput('공부 ##중복',rows,today);
  assert.equal(duplicate.categoryId,null);
  assert.equal(duplicate.newCategoryName,null);
  assert.equal(duplicate.errors.length,1);
});

test('duplicate category names require an explicit selection token retaining stable identity',()=>{
  const rows=[category('first','같은 이름'),category('second','같은 이름'),category('third','다른 이름')];
  const ambiguous=parseQuickInput('할 일 ##"같은 이름"',rows,today);
  assert.equal(ambiguous.categoryId,null);
  assert.equal(ambiguous.errors.length,1);
  const token=categoryInputToken(rows[1],rows);
  assert.equal(token,'##"같은 이름"[second]');
  const selected=parseQuickInput(`할 일 ${token}`,rows,today);
  assert.equal(selected.categoryId,'second');
  assert.equal(selected.title,'할 일');
  assert.deepEqual(selected.errors,[]);
  rows[1].name='바뀐 이름';
  assert.equal(parseQuickInput(`할 일 ${token}`,rows,today).categoryId,'second');
});

test('multiple directives of the same kind are errors and never silently override one another',()=>{
  for(const input of ['##박사과정 ##연구','@오늘 @내일','$30 $20260908']){
    const result=parse(`공부 ${input}`);
    assert.equal(result.errors.length,1,input);
    assert.equal(result.tokens.length,1,input);
    assert.ok(result.title.includes(input.split(' ')[1]),input);
  }
  const invalidFirst=parse('공부 @잘못 @오늘');
  assert.equal(invalidFirst.errors.length,2);
  assert.equal(invalidFirst.scheduledDate,null);
  assert.equal(invalidFirst.title,'공부 @잘못 @오늘');
});

test('email addresses, C# and embedded markers remain literal title content',()=>{
  for(const title of ['C# 공부','a@example.com 연락','repo#issue 보기','가격$30 확인','(#박사과정) 메모']){
    const result=parse(title);
    assert.equal(result.title,title);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.tokens.length,0);
  }
});

test('escaping a standalone marker writes a literal title without parsing it',()=>{
  const result=parse('공부 \\#박사과정 \\@오늘 \\$30');
  assert.equal(result.title,'공부 #박사과정 @오늘 $30');
  assert.equal(result.categoryId,null);
  assert.equal(result.scheduledDate,null);
  assert.equal(result.deadlineDate,null);
  assert.deepEqual(result.errors,[]);
});

test('escaped backslash prefixes stay literal and never activate marker autocomplete',()=>{
  const text=String.raw`공부 \\#박사과정 \\@오늘 \\$30`;
  const result=parse(text);
  assert.equal(result.title,String.raw`공부 \#박사과정 \@오늘 \$30`);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.tokens.length,0);
  assert.equal(quickInputTokenAtCaret(text,text.length),null);
});

test('ordinary backslash and UNC-style title text is preserved without interpreting escapes',()=>{
  for(const text of [String.raw`공유 \\server\share`,String.raw`\파일 \\파일`,String.raw`끝 \\`]){
    const result=parse(text);
    assert.equal(result.title,text);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.tokens.length,0);
  }
});

test('title cleanup preserves internal whitespace and removes only directive boundary whitespace',()=>{
  assert.equal(parse('  교재  챕터1  공부  ').title,'교재  챕터1  공부');
  assert.equal(parse('교재  챕터1 ##박사과정  공부 @오늘').title,'교재  챕터1 공부');
  assert.equal(parse('##박사과정 @오늘 $30').title,'');
  assert.equal(parse('').title,'');
  assert.equal(parse(' ##박사과정 \\@오늘 ').title,'@오늘');
});

test('the 500 character title limit applies after metadata cleanup without truncating user content',()=>{
  const title='가'.repeat(500);
  assert.deepEqual(parse(title).errors,[]);
  const withMetadata=parse(`${title} ##박사과정 @오늘 $30`);
  assert.equal(withMetadata.title,title);
  assert.equal(withMetadata.categoryId,'phd');
  assert.deepEqual(withMetadata.errors,[]);
  const tooLong=parse(`${title}나 ##박사과정 @오늘 $30`);
  assert.equal(tooLong.title,`${title}나`);
  assert.equal(tooLong.title.length,501);
  assert.deepEqual(tooLong.errors,['할 일 제목은 500자까지 입력할 수 있어요.']);
});

test('autocomplete identifies a token at the caret and replacement bounds away from the end',()=>{
  const text='공부 #박사 @오늘';
  assert.deepEqual(quickInputTokenAtCaret(text,4),{start:3,end:6,prefix:'#',query:''});
  assert.deepEqual(quickInputTokenAtCaret(text,5),{start:3,end:6,prefix:'#',query:'박'});
  assert.deepEqual(quickInputTokenAtCaret(text,6),{start:3,end:6,prefix:'#',query:'박사'});
  assert.deepEqual(quickInputTokenAtCaret(text,10),{start:7,end:10,prefix:'@',query:'오늘'});
  assert.equal(quickInputTokenAtCaret(text,7),null);
  assert.equal(quickInputTokenAtCaret('C# 공부',2),null);
  assert.equal(quickInputTokenAtCaret('a@example.com',5),null);
  assert.equal(quickInputTokenAtCaret('공부 \\#박사',7),null);
});

test('autocomplete handles unfinished quoted names and selects the entire existing token',()=>{
  const partial='공부 ##"연구 프';
  assert.deepEqual(quickInputTokenAtCaret(partial,partial.length),{start:3,end:partial.length,prefix:'##',query:'연구 프'});
  const complete='공부 ##"연구 프로젝트" @오늘';
  assert.deepEqual(quickInputTokenAtCaret(complete,8),{start:3,end:14,prefix:'##',query:'연구'});
});
