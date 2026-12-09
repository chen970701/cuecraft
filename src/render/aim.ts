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
  return computeAimGuide(match, angle).length;
}

export interface AimGuide {
  /** 母球中心沿瞄准方向到接触点的距离 */
  length: number;
  /** 接触到的目标球（没有球、只打到库边时为 null） */
  target: { id: number; x: number; y: number } | null;
  /** 接触瞬间母球球心位置 */
  contactX: number;
  contactY: number;
  /** 目标球被撞后的运动方向（两球心连线方向，不考虑投掷效应与加塞） */
  nx: number;
  ny: number;
}

/**
 * 瞄准辅助的几何信息：
 *  - 母球沿瞄准方向到第一个障碍的距离；
 *  - 若障碍是球，给出接触瞬间两球心连线方向（目标球大致运动方向）。
 *
 * 只做几何计算：不含旋转、投掷效应（throw）、杆偏（squirt），
 * 也不考虑目标球之后与其它球或库边的碰撞，仅供新手参考方向。
 */
export function computeAimGuide(match: Match, angle: number): AimGuide {
  const cue = match.cueBall;
  const R = match.spec.dimensions.ballRadius;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = Number.POSITIVE_INFINITY;
  let target: AimGuide['target'] = null;

  for (const rail of match.geometry.rails) {
    const dn = (cue.x - rail.ax) * rail.nx + (cue.y - rail.ay) * rail.ny;
    const vn = dx * rail.nx + dy * rail.ny;
    if (vn < 0) {
      const t = (R - dn) / vn;
      if (t > 0 && t < best) {
        best = t;
        target = null;
      }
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
    if (t > 0 && t < best) {
      best = t;
      target = { id: b.id, x: b.x, y: b.y };
    }
  }

  const length = Number.isFinite(best) ? best : 3;
  const contactX = cue.x + dx * length;
  const contactY = cue.y + dy * length;

  let nx = 0;
  let ny = 0;
  if (target) {
    // 接触瞬间两球心连线：目标球沿该方向被撞出
    const vx = target.x - contactX;
    const vy = target.y - contactY;
    const len = Math.hypot(vx, vy);
    if (len > 1e-9) {
      nx = vx / len;
      ny = vy / len;
    }
  }

  return { length, target, contactX, contactY, nx, ny };
}

/**
 * 目标球指向线的长度：从目标球球心沿撞出方向，裁剪到台面内（不穿出库边）。
 */
export function guideLength(match: Match, x: number, y: number, nx: number, ny: number): number {
  const { halfLength, halfWidth } = match.geometry;
  const R = match.spec.dimensions.ballRadius;
  const max = 0.6;
  let limit = max;
  if (nx > 1e-6) limit = Math.min(limit, (halfLength - R - x) / nx);
  else if (nx < -1e-6) limit = Math.min(limit, (-halfLength + R - x) / nx);
  if (ny > 1e-6) limit = Math.min(limit, (halfWidth - R - y) / ny);
  else if (ny < -1e-6) limit = Math.min(limit, (-halfWidth + R - y) / ny);
  return Math.max(0, limit);
}
