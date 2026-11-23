/** Myth-inspired palettes, with unique surfaces and contrast-adjusted text roles. */
const specifications = [
  ["zeus","Zeus","올림포스 · 청금석 하늘과 황금 번개","#1746A2","#C69612","#607FC7","#DDE7FA","#14265B","light"],
  ["hera","Hera","공작의 여왕 · 에메랄드와 왕관 자주색","#14654D","#8F2C70","#B99326","#DDEEE3","#173E31","light"],
  ["poseidon","Poseidon","삼지창 · 깊은 바다와 산호, 바다 거품","#006C87","#CE6038","#238C78","#D6F1F0","#004052","light"],
  ["athena","Athena","청동 방패 · 올리브와 대리석, 남빛 지혜","#566127","#8B6234","#344D7F","#E8ECD2","#313B1C","light"],
  ["apollo","Apollo","태양의 리라 · 황금빛과 월계수","#986006","#277546","#BE5B24","#FFF0BF","#533608","light"],
  ["artemis","Artemis","달의 사냥꾼 · 은빛 달과 밤의 숲","#A4D6C5","#D5D9EC","#9AABE3","#233C37","#DDEFE9","dark"],
  ["aphrodite","Aphrodite","진주 조개 · 산호 장미와 바다 청옥","#B42F65","#238D91","#B18740","#FFE0EA","#642343","light"],
  ["ares","Ares","전쟁의 투구 · 피의 진홍과 검은 철","#FF827A","#C9A45D","#93A0B2","#44252B","#FFE0DC","dark"],
  ["hephaestus","Hephaestus","대장간 · 숯빛 바탕과 구리, 용광로 불꽃","#FFA45F","#F4D17E","#7FC0CE","#422C20","#FFDFB8","dark"],
  ["demeter","Demeter","황금 밀밭 · 짙은 잎과 수확의 금색","#327343","#B38312","#AA5C2E","#E4EECF","#244B2D","light"],
  ["hermes","Hermes","날개 달린 전령 · 청록과 주홍, 황금 날개","#007E7B","#C9512D","#967207","#D6F1E8","#004842","light"],
  ["dionysus","Dionysus","포도와 담쟁이 · 와인 자주색과 잎의 초록","#80216C","#47763C","#B28217","#EED8EC","#47133E","light"],
  ["heracles","Heracles","사자 가죽 · 황토 금빛과 붉은 대지","#906019","#A74228","#365A8C","#F3E2BD","#513D18","light"],
  ["theseus","Theseus","미궁의 영웅 · 테라코타와 에게해 남색","#A4472A","#22548B","#9F8227","#F2DECC","#612E20","light"],
  ["orpheus","Orpheus","황금 리라 · 깊은 청록과 음악의 금빛","#265C65","#A87D16","#754471","#DCECEF","#173C46","light"],
  ["hestia","Hestia","신성한 화로 · 따뜻한 벽돌과 불꽃 호박색","#A34837","#9A7320","#556E50","#F6DDD0","#5D2C23","light"],
  ["hades","Hades","명계의 왕 · 흑요석과 지하의 황금, 보라","#C6A7ED","#E0BD63","#94BBB3","#34283F","#F0DEF9","dark"],
  ["persephone","Persephone","석류와 봄 · 석류 진홍과 새싹 초록","#A91E43","#508B43","#957124","#F8DFE0","#61192E","light"],
  ["psyche","Psyche","나비의 날개 · 보랏빛과 민트, 진주","#6551AB","#27877B","#AE517D","#EAE0F8","#3F326B","light"],
  ["medusa","Medusa","뱀과 석상 · 말라카이트와 검은 돌","#1D735B","#A5822E","#586678","#D7E7DE","#173D32","light"],
  ["prometheus","Prometheus","훔친 불 · 불꽃 주황과 코발트 하늘","#B34B16","#2D60AA","#877416","#F8E0C8","#6B310F","light"],
  ["nike","Nike","승리의 날개 · 흰 대리석과 황금, 푸른 하늘","#856413","#346B9B","#6B7586","#F0E8CB","#51451B","light"],
  ["nyx","Nyx","태초의 밤 · 심연의 남색과 별빛 은색","#B8C9FF","#D6B2F1","#84D4D6","#252948","#E4E9FF","dark"],
  ["moirai","Moirai","운명의 세 실 · 자주색과 붉은 실, 청동","#603D68","#A83D40","#8D762F","#EADFE8","#39243F","light"],
  ["eros","Eros","사랑의 화살 · 선명한 장미와 살구, 하늘빛","#BC2557","#AB631B","#357AAD","#FFDDE6","#711B38","light"],
  ["achilles","Achilles","청동 방패 · 붉은 망토와 바다빛, 밝은 대리석","#9E283D","#987029","#2D728C","#ECD8DF","#642135","light"],
] as const;

// canvas, surface, sidebar: deliberately distinct for each myth.
const skins:Record<ThemeId,readonly [string,string,string]> = {
  zeus: ["#EFF4FF","#FFFFFF","#DDE7FB"],
  hera: ["#EFF7EE","#FDFFFA","#D2E9DB"],
  poseidon: ["#E9F7F7","#F9FFFF","#CBE6E9"],
  athena: ["#F1F2E5","#FEFEF6","#E0E3C8"],
  apollo: ["#FFF7DD","#FFFEF6","#F5E4AC"],
  artemis: ["#101F20","#192D2E","#132925"],
  aphrodite: ["#FFF0F4","#FFFAFD","#F6D4E2"],
  ares: ["#231619","#332126","#2E1A20"],
  hephaestus: ["#201915","#30251D","#2A1F17"],
  demeter: ["#F0F5E1","#FCFFF4","#DDE9BF"],
  hermes: ["#EBF9F1","#FAFFFD","#CBEADF"],
  dionysus: ["#F7EAF7","#FFF9FE","#EACDE6"],
  heracles: ["#F5EBD7","#FFFBF1","#E9D3A6"],
  theseus: ["#FAEDE2","#FFFAF5","#EDCEB7"],
  orpheus: ["#EAF3F6","#FAFEFF","#CDDFE5"],
  hestia: ["#FFF1E7","#FFFBF7","#F0D4C0"],
  hades: ["#1C1724","#2B2235","#251C30"],
  persephone: ["#FFF0EE","#FFFAF8","#F3D5D4"],
  psyche: ["#F2EEFC","#FCFAFF","#DED6F3"],
  medusa: ["#EBF1EA","#FAFDF8","#CDDDD0"],
  prometheus: ["#FFF0DE","#FFFCF6","#F1D3AA"],
  nike: ["#F4F4ED","#FFFFFF","#E2E4D7"],
  nyx: ["#11162B","#1C2440","#171D35"],
  moirai: ["#F3EBF1","#FFFAFD","#E0CADB"],
  eros: ["#FFF1F6","#FFFDFE","#F9CEDF"],
  achilles: ["#EEF3F5","#FFFDF6","#E1D8C6"],
};

export type ThemeId = typeof specifications[number][0];
export const DEFAULT_THEME: ThemeId = 'zeus';
export const LEGACY_THEMES: Readonly<Record<string, ThemeId>> = Object.freeze({
  slate: 'zeus', ocean: 'poseidon', forest: 'demeter',
  lavender: 'dionysus', rose: 'aphrodite', midnight: 'hades',
});

function channels(hex: string): number[] {
  return [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
}
function mix(color: string, target: string, amount: number): string {
  const end = channels(target);
  return '#' + channels(color).map((start, i) => Math.round(start + (end[i] - start) * amount).toString(16).padStart(2, '0')).join('');
}
const luminance = (color: string) => channels(color).map(value => {
  const c = value / 255;
  return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
}).reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);
export const contrastRatio = (a: string, b: string): number => {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
};
function readable(color: string, backgrounds: string[], dark: boolean, minimum = 4.6): string {
  for (let step = 0; step <= 100; step++) {
    const candidate = mix(color, dark ? '#ffffff' : '#000000', step / 100);
    if (backgrounds.every(bg => contrastRatio(candidate, bg) >= minimum)) return candidate;
  }
  return dark ? '#ffffff' : '#000000';
}

/** Section bands are separate from primary task selection, not another primary tint.
 * 1.6 is an internal background-separation target, not a WCAG text threshold.
 */
export function sectionHeadingPalette(surface:string,accent:string,ornament:string,secondary:string,dark:boolean){
  const hue=(color:string)=>{const [r,g,b]=channels(color).map(v=>v/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo;if(!delta)return 0;const h=hi===r?(g-b)/delta:hi===g?(b-r)/delta+2:(r-g)/delta+4;return (h*60+360)%360;};
  const gap=(a:string,b:string)=>{const angle=Math.abs(hue(a)-hue(b));return Math.min(angle,360-angle);};
  const selectedTask=mix(surface,accent,.11),hover=mix(surface,dark?'#F0EDF3':'#292625',.06);
  const candidates=[ornament,secondary,...(dark?['#e6b962','#aebef2','#8ed6ca']:['#96701f','#655198','#2b796e'])].filter(tone=>gap(tone,accent)>=45);
  for(const tone of candidates)for(const amount of [.34,.42,.50,.58,.66,.74,.82]){
    const background=mix(surface,tone,amount);
    if(contrastRatio(background,selectedTask)<1.6||contrastRatio(background,surface)<1.6||contrastRatio(background,hover)<1.5)continue;
    const foreground=readable(tone,[background,surface],dark,4.6),edge=readable(tone,[background,surface],dark,3.05);
    if(contrastRatio(foreground,background)<4.6||contrastRatio(edge,background)<3.05)continue;
    return {'--section-band-bg':background,'--section-band-text':foreground,'--section-band-edge':edge};
  }
  throw new Error('A distinct readable section palette could not be generated');
}
export const CLASSIC_SECTION_BAND=sectionHeadingPalette('#ffffff','#245fc4','#8b5aa9','#a57a1a',false);

function palette(seed: string, ornament: string, secondaryColor:string, specifiedSoft:string, strong:string, dark: boolean, id:ThemeId) {
  const [canvas,surface,sidebar]=skins[id];
  const field=mix(surface,sidebar,.35);
  const hover = specifiedSoft, soft = specifiedSoft;
  const backgrounds = [canvas, surface, sidebar, field, hover, soft];
  const accent = readable(seed, backgrounds, dark);
  const text = readable(dark?(id==='nyx'?'#F2F1F6':'#F0EDF3'):'#292625', backgrounds, dark, 7);
  const secondary = readable(dark?'#DFDBE5':'#484340', backgrounds, dark, 7);
  const muted = readable(dark?'#CDC8D6':'#59514B', backgrounds, dark, 7);
  const state = (color: string) => {
    const bg = mix(color, dark ? '#101722' : '#ffffff', dark ? .84 : .92);
    return {color: readable(color, [...backgrounds, bg], dark), bg};
  };
  const success = state(dark ? '#98d5ad' : '#50745C');
  const warning = state(dark ? '#ebc887' : '#A96C25');
  const danger = state(dark ? '#efadb0' : '#A23F47');
  const toast = dark ? mix(seed, '#ffffff', .84) : mix(seed, '#101722', .45);
  return {
    '--canvas': canvas, '--surface': surface, '--surface-raised': surface, '--sidebar': sidebar, '--field': field,
    '--text': text, '--text-secondary': secondary, '--muted': muted, '--line':mix(seed,canvas,dark?.68:.73),
    '--blue': accent, '--accent': accent, '--accent-hover': mix(accent, dark ? '#ffffff' : '#000000', .12),
    '--accent-soft': soft, '--on-accent': dark ? '#11151c' : '#ffffff', '--hover': hover, '--focus': accent,
    '--success': success.color, '--success-bg': success.bg, '--warning': warning.color, '--warning-bg': warning.bg,
    '--danger': danger.color, '--danger-bg': danger.bg, '--shadow': dark ? '#00000050' : '#20304a20',
    '--overlay': dark ? '#03060dbc' : '#17243770', '--toast': toast, '--on-toast': dark ? '#151a23' : '#ffffff',
    '--category-1': readable(ornament, backgrounds, dark, 3),
    '--category-2': readable(secondaryColor,backgrounds,dark,3), '--category-3': readable(seed,backgrounds,dark,3),
    '--myth-primary':seed, '--ornament':ornament, '--myth-secondary':secondaryColor, '--strong':strong,
    ...sectionHeadingPalette(surface,accent,ornament,secondaryColor,dark),
  };
}

export const THEMES = specifications.map(([id, name, description, seed, ornament, secondaryColor, soft, strong, scheme]) => {
  const roles = palette(seed, ornament, secondaryColor, soft, strong, scheme === 'dark',id);
  return {id, name, description, scheme, palette: roles, colors: [seed, ornament, secondaryColor, roles['--canvas']]};
});

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEMES.some(theme => theme.id === value);
}
export function resolveThemeId(value: unknown): ThemeId {
  if (isThemeId(value)) return value;
  return typeof value === 'string' && Object.hasOwn(LEGACY_THEMES, value) ? LEGACY_THEMES[value] : DEFAULT_THEME;
}
export function themeById(id: ThemeId) {
  return THEMES.find(theme => theme.id === id)!;
}
