import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source=fs.readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
const ast=ts.createSourceFile('main.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const nodes:ts.Node[]=[];
const visit=(node:ts.Node)=>{nodes.push(node);ts.forEachChild(node,visit);};visit(ast);

test('D-Day offers timeline, project deadlines and a separate D-Day-only calendar',()=>{
 const tabs=nodes.find(node=>ts.isJsxElement(node)&&node.openingElement.attributes.properties.some(prop=>ts.isJsxAttribute(prop)&&prop.name.getText(ast)==='className'&&prop.initializer&&ts.isStringLiteral(prop.initializer)&&prop.initializer.text==='dday-view-tabs'));
 assert.ok(tabs&&ts.isJsxElement(tabs));
 const views=nodes.find(node=>ts.isVariableDeclaration(node)&&node.name.getText(ast)==='DDAY_VIEWS');
 assert.ok(views);
 assert.deepEqual([...views.getText(ast).matchAll(/id: '([^']+)', label: '([^']+)'/g)].map(match=>match.slice(1)),[
  ['timeline','타임라인'],['projects','프로젝트 마감일'],['calendar','캘린더'],
 ]);
 assert.match(tabs.getText(ast),/DDAY_VIEWS\.map/);
 assert.match(tabs.getText(ast),/aria-selected=\{ddayDisplay===id\}/);
});

test('D-Day switches only its own presentation and retains shared category filtering',()=>{
 assert.ok(nodes.some(node=>ts.isIfStatement(node)&&node.expression.getText(ast)==="view==='dday'"&&node.thenStatement.getText(ast).includes('<DdayTimeline')));
 assert.match(source,/const unboundedShown=view==='dday'&&effectiveDdayGroup!=='all'\?/);
 const dday=nodes.find(node=>ts.isIfStatement(node)&&node.expression.getText(ast)==="view==='dday'"&&node.thenStatement.getText(ast).includes('<DdayTimeline'))!;
 assert.match(dday.getText(ast),/<DdayCalendar/);
 assert.doesNotMatch(dday.getText(ast),/<MonthCalendar|googleCalendar|google\./);
 assert.match(source,/ddayCalendarMonth/);
 assert.match(source,/view==='dday'\?'dday-timeline-workspace'/);
});
