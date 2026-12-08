import type { Match } from '../core/game/match';
import { liveRefs } from '../state/store';

/** 击球开始后冻结的瞄准角度：出杆动画与物理模拟期间视角和球杆都保持不动 */
export const frozenAim = { angle: 0 };

export function currentAimAngle(match: Match): number {
  if (match.phase === 'aiming' && !liveRefs.strike) {
    frozenAim.angle = liveRefs.aimAngle;
  }
  return frozenAim.angle;
}

/**
 * 瞄准线长度：从母球沿瞄准方向到第一个几何障碍（球或库边）。
 * 纯几何计算，不预测任何球路。
 */
export function computeAimLength(match: Match, angle: number): number {
  const cue = match.cueBall;
  const R = match.spec.dimensions.ballRadius;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = Number.POSITIVE_INFINITY;

  for (const rail of match.geometry.rails) {
    const dn = (cue.x - rail.ax) * rail.nx + (cue.y - rail.ay) * rail.ny;
    const vn = dx * rail.nx + dy * rail.ny;
    if (vn < 0) {
      const t = (R - dn) / vn;
      if (t > 0 && t < best) best = t;
    }
  }

  for (const b of match.sim.balls) {
    if (b.id === 0 || b.pocketed || b.out) continue;
    const ox = b.x - cue.x;
    const oy = b.y - cue.y;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    const rr = 4 * R * R;
    if (perp2 >= rr) continue;
    const t = proj - Math.sqrt(rr - perp2);
    if (t > 0 && t < best) best = t;
  }

  return Number.isFinite(best) ? best : 3;
}
