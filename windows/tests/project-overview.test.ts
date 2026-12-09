import assert from 'node:assert/strict';
import test from 'node:test';
import {projectOverviewStats} from '../src/projectOverviewModel';
import type {Task} from '../src/types';
test('overview distinguishes incomplete deadlines from completed and deleted work without mutating tasks',()=>{
 const tasks=[{id:'past',deadlineDate:'2026-09-28',completedAt:null,deletedAt:null},{id:'today',deadlineDate:'2026-10-14',completedAt:null,deletedAt:null},{id:'done',deadlineDate:'2026-09-28',completedAt:'2026-10-01',deletedAt:null},{id:'deleted',deadlineDate:'2026-09-28',completedAt:null,deletedAt:'2026-10-01'}] as Task[],before=structuredClone(tasks);
 assert.deepEqual(projectOverviewStats(tasks,'2026-10-14'),{total:3,completed:1,remaining:2,overdue:1,percent:33});assert.deepEqual(tasks,before);
});
test('empty and fully completed categories have stable progress',()=>{
 assert.deepEqual(projectOverviewStats([],'2026-10-14'),{total:0,completed:0,remaining:0,overdue:0,percent:0});assert.equal(projectOverviewStats([{completedAt:'done',deletedAt:null}] as Task[],'2026-10-14').percent,100);
});
