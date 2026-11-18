export type GooglePalette={calendar?:Record<string,{background:string;foreground?:string}>;event?:Record<string,{background:string;foreground?:string}>};
export function googleHex(value:unknown):string|undefined {
  if(typeof value!=='string')return;
  const color=value.trim();if(/^#[\da-f]{6}$/i.test(color))return color.toLowerCase();
  if(/^#[\da-f]{3}$/i.test(color))return '#'+[...color.slice(1)].map(c=>c+c).join('').toLowerCase();
}
export function googleFallbackColor(id:string):string {
  let hash=2166136261;for(const char of id)hash=Math.imul(hash^char.charCodeAt(0),16777619);
  const hue=(hash>>>0)%360,c=.55,x=c*(1-Math.abs((hue/60)%2-1)),m=.22;
  const rgb=hue<60?[c,x,0]:hue<120?[x,c,0]:hue<180?[0,c,x]:hue<240?[0,x,c]:hue<300?[x,0,c]:[c,0,x];
  return '#'+rgb.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');
}
export function googleCalendarColor(calendar:{id:string;backgroundColor?:string;colorId?:string},palette:GooglePalette={},override?:string):string {
  return googleHex(override)??googleHex(calendar.backgroundColor)??googleHex(palette.calendar?.[calendar.colorId??'']?.background)??googleFallbackColor(calendar.id);
}
export function googleEventColor(event:{backgroundColor?:string;colorId?:string},calendarColor:string,palette:GooglePalette={}):string {
  return googleHex(event.backgroundColor)??googleHex(palette.event?.[event.colorId??'']?.background)??calendarColor;
}
const luminance=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
export function googleColorStyle(color?:string) {
  const background=googleHex(color)??'#4285f4',light=luminance(background);
  const darkContrast=(light+.05)/(luminance('#172236')+.05),whiteContrast=1.05/(light+.05);
  const ink=darkContrast>=4.5&&darkContrast>=whiteContrast?'#172236':whiteContrast>=4.5?'#ffffff':'#000000';
  return {'--google-event-bg':background,'--google-event-ink':ink};
}
