import assert from 'node:assert/strict';
import test from 'node:test';
import {CLASSIC_SECTION_BAND,THEMES,contrastRatio,sectionHeadingPalette} from '../src/themeCatalog';
const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
test('every section band differs in luminance from normal, hovered and selected task rows',()=>{
 for(const theme of THEMES){const p=theme.palette,bg=p['--section-band-bg'];for(const [label,row,minimum] of [['normal',p['--surface'],1.6],['selected',mix(p['--surface'],p['--accent'],.11),1.6],['hover',mix(p['--surface'],p['--text'],.06),1.49]] as const)assert(contrastRatio(bg,row)>=minimum,theme.id+' '+label);}
});
test('section labels, badges and tool icons stay readable and edges remain visible',()=>{
 for(const theme of THEMES){const p=theme.palette;for(const bg of [p['--section-band-bg'],p['--surface']]){assert(contrastRatio(p['--section-band-text'],bg)>=4.5,theme.id+' text');assert(contrastRatio(p['--section-band-edge'],bg)>=3,theme.id+' edge');}}
});
test('classic appearance has its own secondary band independent of the chosen myth theme',()=>{
 assert.deepEqual(CLASSIC_SECTION_BAND,sectionHeadingPalette('#ffffff','#245fc4','#8b5aa9','#a57a1a',false));
 assert(contrastRatio(CLASSIC_SECTION_BAND['--section-band-bg'],mix('#ffffff','#245fc4',.11))>=1.6);
 assert(contrastRatio(CLASSIC_SECTION_BAND['--section-band-text'],CLASSIC_SECTION_BAND['--section-band-bg'])>=4.5);
});
test('the previous primary 17-percent tint fails the new selected-row separation gate',()=>{
 for(const theme of THEMES){const p=theme.palette;assert(contrastRatio(mix(p['--surface'],p['--accent'],.17),mix(p['--surface'],p['--accent'],.11))<1.55,theme.id);}
});
test('similar preferred tones use a distinct fallback rather than the primary selection tint',()=>{
 const p=sectionHeadingPalette('#ffffff','#245fc4','#245fc4','#245fc4',false);
 assert(contrastRatio(p['--section-band-bg'],mix('#ffffff','#245fc4',.11))>=1.6);
 assert(contrastRatio(p['--section-band-text'],p['--section-band-bg'])>=4.5);
});
test('all generated section roles are deterministic opaque colors and theme IDs are unchanged',()=>{
 for(const theme of THEMES){const p=theme.palette,again=sectionHeadingPalette(p['--surface'],p['--accent'],p['--ornament'],p['--myth-secondary'],theme.scheme==='dark');for(const [role,color] of Object.entries(again)){assert.match(color,/^#[a-f0-9]{6}$/i);assert.equal(color,p[role as keyof typeof p]);}}
 assert.equal(THEMES.length,26);assert.equal(new Set(THEMES.map(t=>t.id)).size,26);
});
