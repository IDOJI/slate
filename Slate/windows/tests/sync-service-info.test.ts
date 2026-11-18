import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {syncServerOrigin} from '../src/syncEndpointLabel';

test('server display accepts Supabase and self-hosted HTTPS origins',()=>{
  assert.equal(syncServerOrigin(' https://example.supabase.co/ '),'https://example.supabase.co');
  assert.equal(syncServerOrigin('https://sync.example.com:8443'),'https://sync.example.com:8443');
});
test('server display strips paths and parameters and rejects embedded credentials',()=>{
  assert.equal(syncServerOrigin('https://example.supabase.co/private/key?token=secret#secret'),'https://example.supabase.co');
  for(const input of ['', 'not a url', 'http://example.com', 'javascript:alert(1)', 'https://user:password@example.com'])assert.equal(syncServerOrigin(input),null);
});
test('service summary is read-only, uses live status, and has no key or token props',()=>{
  const source=fs.readFileSync(new URL('../src/SyncServiceInfo.tsx',import.meta.url),'utf8');
  assert.match(source,/Supabase/);assert.match(source,/Google Calendar/);
  assert.match(source,/syncServerOrigin\(status\?\.url/);
  assert.match(source,/calendarStatus\.connected\?tr\('읽기 전용'\)/);assert.doesNotMatch(source,/tr\('양방향'\)/);
  assert.match(source,/status\.secureStorageBlocked/);
  assert.doesNotMatch(source,/publishableKey|access_token|refresh_token|accountEmail|onClick|bridge\(/);
  const main=fs.readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
  assert.match(main,/tab==='sync'&&<SyncServiceInfo status=\{status\} calendarStatus=\{googleCalendar.status\}/);
});
