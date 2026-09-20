/** Palettes from user supplied design documents. UI text variants are contrast adjusted. */
const specifications = [
  [
    "zeus",
    "제우스",
    "Thunder · 로열 블루와 번개 금색",
    "#3E5F9F",
    "#D6AD45",
    "#829AC7",
    "#EAF0FA",
    "#243B68",
    "light"
  ],
  [
    "hera",
    "헤라",
    "Peacock · 진홍과 공작 청록",
    "#8F4058",
    "#2F7770",
    "#C78A9E",
    "#F7E9EE",
    "#5D2738",
    "light"
  ],
  [
    "poseidon",
    "포세이돈",
    "Aegean · 에게해와 바다 거품",
    "#236C83",
    "#4A9B9D",
    "#76B9BA",
    "#E4F1F3",
    "#154957",
    "light"
  ],
  [
    "athena",
    "아테나",
    "Wisdom · 인디고와 청동",
    "#4A4F83",
    "#A47A3A",
    "#7379A3",
    "#ECECF5",
    "#2E3157",
    "light"
  ],
  [
    "apollo",
    "아폴론",
    "Laurel · 황토 금빛과 월계수",
    "#9A6A13",
    "#7C893B",
    "#D7AA42",
    "#FBF2D3",
    "#5E400B",
    "light"
  ],
  [
    "artemis",
    "아르테미스",
    "Moon · 남색과 은빛 달",
    "#485A88",
    "#A9B1C6",
    "#6F7FA6",
    "#EDF0F7",
    "#2D3859",
    "light"
  ],
  [
    "aphrodite",
    "아프로디테",
    "Rose · 말린 장미와 샴페인",
    "#A84F6D",
    "#D49AAA",
    "#C9A05E",
    "#F9EAF0",
    "#6A2F46",
    "light"
  ],
  [
    "ares",
    "아레스",
    "War · 진홍과 철색",
    "#982F3B",
    "#696A70",
    "#BE5960",
    "#F7E7E7",
    "#5B1820",
    "light"
  ],
  [
    "hephaestus",
    "헤파이스토스",
    "Forge · 구리와 불씨",
    "#9A472F",
    "#D1773D",
    "#756058",
    "#F6E8DF",
    "#5B2A20",
    "light"
  ],
  [
    "demeter",
    "데메테르",
    "Harvest · 올리브와 밀",
    "#64743A",
    "#C29445",
    "#90995E",
    "#F2F0DC",
    "#414C26",
    "light"
  ],
  [
    "hermes",
    "헤르메스",
    "Swift · 청록과 전령의 금빛",
    "#2A6F76",
    "#C8A14A",
    "#68A5A7",
    "#E5F1F0",
    "#17474D",
    "light"
  ],
  [
    "dionysus",
    "디오니소스",
    "Wine · 포도와 담쟁이",
    "#6E3A72",
    "#914259",
    "#707A43",
    "#F2E8F3",
    "#432247",
    "light"
  ],
  [
    "heracles",
    "헤라클레스",
    "Twelve Labors · 보라와 사자 금색",
    "#5C4A7C",
    "#567A53",
    "#B38A43",
    "#EEEAF4",
    "#382B4D",
    "light"
  ],
  [
    "theseus",
    "테세우스",
    "Labyrinth · 에게해와 금빛 실",
    "#3F5F78",
    "#BE934D",
    "#A66D51",
    "#E8EFF4",
    "#273D4E",
    "light"
  ],
  [
    "orpheus",
    "오르페우스",
    "Lyre · 은빛과 황금 리라",
    "#6E6887",
    "#B79A59",
    "#C8CBD2",
    "#F1EFF6",
    "#433F56",
    "light"
  ],
  [
    "hestia",
    "헤스티아",
    "Hearth · 벽난로와 따뜻한 집",
    "#A85D45",
    "#D6A45D",
    "#C98262",
    "#FAEEE5",
    "#67382E",
    "light"
  ],
  [
    "hades",
    "하데스",
    "Underworld · 먹색과 자줏빛",
    "#AAA4C5",
    "#C191B9",
    "#B69A62",
    "#302C3B",
    "#F0EDF3",
    "dark"
  ],
  [
    "persephone",
    "페르세포네",
    "Pomegranate · 석류와 봄",
    "#80576F",
    "#A7A65B",
    "#B97A83",
    "#F5EAF0",
    "#513747",
    "light"
  ],
  [
    "psyche",
    "프시케",
    "Butterfly · 라벤더와 진주",
    "#7776A7",
    "#B8A7CF",
    "#92A6BC",
    "#F0EEF8",
    "#4B496F",
    "light"
  ],
  [
    "medusa",
    "메두사",
    "Serpent · 회녹색과 돌",
    "#526A5B",
    "#A39065",
    "#788879",
    "#E9EFEA",
    "#34443A",
    "light"
  ],
  [
    "prometheus",
    "프로메테우스",
    "Firebringer · 불꽃과 지식",
    "#A34E36",
    "#D9903F",
    "#BD7051",
    "#F7EAE1",
    "#663023",
    "light"
  ],
  [
    "nike",
    "니케",
    "Victory · 승리와 날개",
    "#457A87",
    "#D2B567",
    "#75A0A6",
    "#E8F1F3",
    "#294B53",
    "light"
  ],
  [
    "nyx",
    "닉스",
    "Night · 깊은 밤과 별",
    "#777CA7",
    "#C1A7CE",
    "#545A82",
    "#292C44",
    "#D5D8EA",
    "dark"
  ],
  [
    "moirai",
    "모이라이",
    "Fate · 운명과 세 가닥 실",
    "#665C72",
    "#B49872",
    "#91869A",
    "#EFECEF",
    "#403946",
    "light"
  ],
  [
    "eros",
    "에로스",
    "Love · 장미와 살구",
    "#B8586C",
    "#D6A07D",
    "#D6A07D",
    "#FAE9ED",
    "#733544",
    "light"
  ]
] as const;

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

function palette(seed: string, ornament: string, secondaryColor:string, specifiedSoft:string, strong:string, dark: boolean, id:string) {
  const tone = (amount: number) => mix(seed, dark ? '#090c13' : '#ffffff', amount);
  const canvas = dark?(id==='nyx'?'#151622':'#17161D'):'#FBF8F2', surface = dark?(id==='nyx'?'#202238':'#211F29'):'#FFFFFF';
  const sidebar = dark?canvas:'#F3EEE6', field = dark?surface:'#F3EEE6';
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
    '--text': text, '--text-secondary': secondary, '--muted': muted, '--line': dark?'#514B60':'#DED5C9',
    '--blue': accent, '--accent': accent, '--accent-hover': mix(accent, dark ? '#ffffff' : '#000000', .12),
    '--accent-soft': soft, '--on-accent': dark ? '#11151c' : '#ffffff', '--hover': hover, '--focus': accent,
    '--success': success.color, '--success-bg': success.bg, '--warning': warning.color, '--warning-bg': warning.bg,
    '--danger': danger.color, '--danger-bg': danger.bg, '--shadow': dark ? '#00000050' : '#20304a20',
    '--overlay': dark ? '#03060dbc' : '#17243770', '--toast': toast, '--on-toast': dark ? '#151a23' : '#ffffff',
    '--category-1': readable(ornament, backgrounds, dark, 3),
    '--category-2': readable(secondaryColor,backgrounds,dark,3), '--category-3': readable(ornament,backgrounds,dark,3),
    '--myth-primary':seed, '--ornament':ornament, '--myth-secondary':secondaryColor, '--strong':strong,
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
