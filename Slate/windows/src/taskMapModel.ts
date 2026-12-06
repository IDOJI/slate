import type {Task} from './types';

export const CARD_WIDTH = 206;
export const CARD_HEIGHT = 83;
export type Point = {x: number; y: number};
export type Edge = [from: string, to: string];
export type Board = {pins: Record<string, Point>; edges: Edge[]};

export function readBoard(raw: string | null): Board {
  if (!raw) return {pins: {}, edges: []};
  const {pins, edges} = JSON.parse(raw);
  if (!pins || typeof pins !== 'object' || Array.isArray(pins) || !Array.isArray(edges)
    || !Object.values(pins).every(p => p && typeof p === 'object' && 'x' in p && 'y' in p &&
      [p.x, p.y].every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0))
    || !edges.every(e => Array.isArray(e) && e.length === 2 && e.every(id => typeof id === 'string'))) {
    throw Error('Invalid task map');
  }
  return {pins, edges};
}

export function toggleEdge(edges: Edge[], from: string, to: string): Edge[] | null {
  if (edges.some(([a,b]) => a === from && b === to)) return edges.filter(([a,b]) => a !== from || b !== to);
  const next = new Map<string, string[]>();
  for (const [a,b] of edges) {
    if (!next.has(a)) next.set(a, []);
    next.get(a)!.push(b);
  }
  const pending = [to], seen = new Set<string>();
  while (pending.length) {
    const id = pending.pop()!;
    if (id === from) return null;
    if (seen.has(id)) continue;
    seen.add(id);
    pending.push(...(next.get(id) ?? []));
  }
  return [...edges, [from, to]];
}

export function mapLayout(tasks: Task[], pins: Record<string, Point>, columns: number) {
  const groups = new Map<string, Task[]>();
  const points = new Map<string, Point>();
  const reserved: Point[] = [];
  for (const task of tasks) {
    const group = JSON.stringify([task.categoryId, task.sectionId]);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(task);
    const pin = pins[task.id];
    if (pin) {points.set(task.id, pin); reserved.push(pin);}
  }
  const lanes = Array<number>(columns).fill(24);
  const hubs: {key: string; at: Point; members: Task[]}[] = [];
  const overlapsPin = (x: number, y: number, h: number) => reserved.some(p =>
    x < p.x + CARD_WIDTH + 8 && x + CARD_WIDTH + 8 > p.x && y < p.y + CARD_HEIGHT + 8 && y + h + 8 > p.y);
  for (const [key, members] of groups) {
    const lane = lanes.indexOf(Math.min(...lanes));
    const x = 24 + lane * 262;
    let y = lanes[lane];
    while (overlapsPin(x,y,34)) y += 52;
    hubs.push({key, at: {x,y}, members});
    y += 54;
    for (const task of members) {
      if (points.has(task.id)) {
        // Keep this card's automatic slot so moving it does not pull the next card up.
        y += CARD_HEIGHT + 16;
        continue;
      }
      while (overlapsPin(x+20,y,CARD_HEIGHT)) y += CARD_HEIGHT + 16;
      points.set(task.id, {x: x+20, y});
      y += CARD_HEIGHT + 16;
    }
    lanes[lane] = y + 24;
  }
  return {points, hubs};
}
