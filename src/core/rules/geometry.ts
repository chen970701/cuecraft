import type { TableSnapshot } from './types';

interface P {
  x: number;
  y: number;
}

/** 点到线段的距离 */
function distPointSegment(p: P, a: P, b: P): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

/**
 * 从母球到目标球某一侧"极边"的切线是否被其他球挡住。
 * 极边切线的切点位于目标球心连线的垂直方向偏移一个球半径处。
 */
function edgePathClear(
  cue: P,
  target: P,
  others: P[],
  R: number,
  side: 1 | -1,
): boolean {
  const dx = target.x - cue.x;
  const dy = target.y - cue.y;
  const len = Math.hypot(dx, dy);
  if (len < 2 * R) return true;
  const px = (-dy / len) * R * side;
  const py = (dx / len) * R * side;
  const tangentPoint = { x: target.x + px, y: target.y + py };
  for (const o of others) {
    if (distPointSegment(o, cue, tangentPoint) < 2 * R - 1e-9) return false;
  }
  return true;
}

/** 母球是否能同时打到目标球的两侧极边（WPBSA 对"未被斯诺克"的判定） */
export function canHitBothEdges(cue: P, target: P, others: P[], R: number): boolean {
  return edgePathClear(cue, target, others, R, 1) && edgePathClear(cue, target, others, R, -1);
}

/** 是否处于斯诺克状态：没有任何一颗活球能被母球同时打到两侧极边 */
export function isSnookered(cue: P, targets: P[], others: P[], R: number): boolean {
  for (const t of targets) {
    const blockers = others.filter((o) => o.x !== t.x || o.y !== t.y);
    if (canHitBothEdges(cue, t, blockers, R)) return false;
  }
  return true;
}

/** 台面上仍在台上的目标球位置 */
export function objectPositions(table: TableSnapshot): Map<number, P> {
  const map = new Map<number, P>();
  for (const o of table.objects) map.set(o.id, { x: o.x, y: o.y });
  return map;
}
