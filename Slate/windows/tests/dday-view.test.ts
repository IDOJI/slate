import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source=fs.readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
const ast=ts.createSourceFile('main.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const nodes:ts.Node[]=[];
const visit=(node:ts.Node)=>{nodes.push(node);ts.forEachChild(node,visit);};visit(ast);

test('D-Day offers timeline and a separate D-Day-only calendar without an itemized list tab',()=>{
 const tabs=nodes.find(node=>ts.isJsxElement(node)&&node.openingElement.attributes.properties.some(prop=>ts.isJsxAttribute(prop)&&prop.name.getText(ast)==='className'&&prop.initializer&&ts.isStringLiteral(prop.initializer)&&prop.initializer.text==='dday-view-tabs'));
 assert.ok(tabs&&ts.isJsxElement(tabs));
 const buttons=tabs.children.filter(node=>ts.isJsxElement(node)&&node.openingElement.tagName.getText(ast)==='button');
 assert.equal(buttons.length,2);
 assert.match(buttons[0].getText(ast),/tr\("타임라인"\)/);
 assert.match(buttons[0].getText(ast),/aria-selected=\{ddayDisplay==='timeline'\}/);
 assert.match(buttons[1].getText(ast),/tr\("캘린더"\)/);
 assert.match(buttons[1].getText(ast),/aria-selected=\{ddayDisplay==='calendar'\}/);
 assert.doesNotMatch(tabs.getText(ast),/tr\("목록"\)/);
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
