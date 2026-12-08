import { integrateQuat } from '../math/vec';
import type { PhysicsParams } from './params';
import type { BallState } from './types';

const SLIP_EPS = 1e-6;

/** 接触点滑移速度：u = v + ω × (−R ẑ) = (vx − R·ωy, vy + R·ωx) */
export function slipVelocity(b: BallState, R: number): { ux: number; uy: number } {
  return { ux: b.vx - R * b.wy, uy: b.vy + R * b.wx };
}

/** 根据当前线速度与角速度重新判定运动状态 */
export function updateMotionState(b: BallState, p: PhysicsParams): void {
  const R = p.ballRadius;
  const { ux, uy } = slipVelocity(b, R);
  const slip = Math.hypot(ux, uy);
  const speed = Math.hypot(b.vx, b.vy);

  if (slip > SLIP_EPS) {
    b.state = 'sliding';
    return;
  }
  if (speed > p.stopSpeed) {
    b.state = 'rolling';
    b.wx = -b.vy / R;
    b.wy = b.vx / R;
    return;
  }
  b.vx = 0;
  b.vy = 0;
  b.wx = 0;
  b.wy = 0;
  b.state = Math.abs(b.wz) > 1e-3 ? 'spinning' : 'rest';
}

/**
 * 在时间 t 内按闭式解推进单球运动。
 *
 * 滑动段（库仑摩擦，滑移方向恒定）：
 *   dv/dt = −μs·g·û
 *   dω/dt = (5·μs·g / 2R)·(ẑ × û)
 *   ⇒ du/dt = −(7/2)·μs·g·û，滑滚转换时刻 ts = 2|u0| / (7·μs·g)
 * 滚动段：匀减速 μr·g，角速度满足纯滚动约束。
 * 垂直轴自旋独立衰减。
 */
export function advanceBall(b: BallState, t: number, p: PhysicsParams): void {
  if (b.state === 'rest' || t <= 0) return;

  const R = p.ballRadius;
  const g = p.gravity;
  let remaining = t;
  let guard = 0;

  while (remaining > 1e-12 && guard++ < 4) {
    if (b.state === 'sliding') {
      const { ux, uy } = slipVelocity(b, R);
      const slip = Math.hypot(ux, uy);
      if (slip <= SLIP_EPS) {
        updateMotionState(b, p);
        continue;
      }
      const hx = ux / slip;
      const hy = uy / slip;
      const ts = (2 * slip) / (7 * p.muSlide * g);
      const dt = Math.min(remaining, ts);
      const decel = p.muSlide * g;
      const k = (5 * p.muSlide * g) / (2 * R);

      b.x += b.vx * dt - 0.5 * decel * dt * dt * hx;
      b.y += b.vy * dt - 0.5 * decel * dt * dt * hy;
      b.vx -= decel * dt * hx;
      b.vy -= decel * dt * hy;
      b.wx += k * dt * -hy;
      b.wy += k * dt * hx;
      remaining -= dt;

      if (dt >= ts) updateMotionState(b, p);
      continue;
    }

    if (b.state === 'rolling') {
      const speed = Math.hypot(b.vx, b.vy);
      if (speed <= p.stopSpeed) {
        updateMotionState(b, p);
        continue;
      }
      const dx = b.vx / speed;
      const dy = b.vy / speed;
      const decel = p.muRoll * g;
      const tStop = speed / decel;
      const dt = Math.min(remaining, tStop);
      const dist = speed * dt - 0.5 * decel * dt * dt;

      b.x += dx * dist;
      b.y += dy * dist;
      const newSpeed = speed - decel * dt;
      b.vx = dx * newSpeed;
      b.vy = dy * newSpeed;
      b.wx = -b.vy / R;
      b.wy = b.vx / R;
      remaining -= dt;

      if (dt >= tStop) updateMotionState(b, p);
      continue;
    }

    // spinning：仅垂直轴自旋
    break;
  }

  // 垂直轴自旋衰减
  if (b.wz !== 0) {
    const decay = p.spinDecay * t;
    if (Math.abs(b.wz) <= decay) b.wz = 0;
    else b.wz -= Math.sign(b.wz) * decay;
  }

  b.q = integrateQuat(b.q, { x: b.wx, y: b.wy, z: b.wz }, t);

  if (b.state === 'spinning' && b.wz === 0) b.state = 'rest';
  if (b.state !== 'spinning' && b.state !== 'rest') updateMotionState(b, p);
  else if (b.state === 'spinning') updateMotionState(b, p);
}
