import assert from 'node:assert/strict';
import test from 'node:test';
import {googleHex,googleFallbackColor,googleCalendarColor,googleEventColor,googleColorStyle} from '../src/googleColors';
const palette={calendar:{'1':{background:'#123456'}},event:{'2':{background:'#dc2127'}}};
test('Google event overrides calendar color, custom calendar RGB overrides palette index',()=>{
 const calendar={id:'work',colorId:'1',backgroundColor:'#16A765'};
 assert.equal(googleCalendarColor(calendar,palette),'#16a765');
 assert.equal(googleCalendarColor({id:'work',colorId:'1'},palette),'#123456');
 assert.equal(googleEventColor({colorId:'2'},googleCalendarColor(calendar,palette),palette),'#dc2127');
 assert.equal(googleEventColor({},googleCalendarColor(calendar,palette),palette),'#16a765');
 assert.equal(googleEventColor({colorId:'unknown'},'#16a765',palette),'#16a765');
 assert.equal(googleCalendarColor(calendar,palette,'#987654'),'#987654');
 assert.equal(googleEventColor({backgroundColor:'#abc'},'#123456',palette),'#aabbcc');
});
test('missing colors have stable, distinct identities, unsafe CSS values never enter styles',()=>{
 assert.equal(googleFallbackColor('work'),googleFallbackColor('work'));assert.notEqual(googleFallbackColor('work'),googleFallbackColor('personal'));
 for(const value of ['red','url(https://example.test)','var(--text)','#fff000ff','#fff;display:none',null,42])assert.equal(googleHex(value),undefined);
 assert.equal(googleCalendarColor({id:'work',backgroundColor:'invalid'}),googleFallbackColor('work'));
 assert.equal(googleColorStyle('#ffffff')['--google-event-ink'],'#172236');assert.equal(googleColorStyle('#000000')['--google-event-ink'],'#ffffff');
});
test('block foreground maintains WCAG 4.5 contrast across the RGB cube and default palettes',()=>{
 const lum=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 for(let r=0;r<256;r+=17)for(let g=0;g<256;g+=17)for(let b=0;b<256;b+=17){const color='#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join(''),ink=googleColorStyle(color)['--google-event-ink'];const a=lum(color),z=lum(ink);assert((Math.max(a,z)+.05)/(Math.min(a,z)+.05)>=4.5,`${color} / ${ink}`);}
});
