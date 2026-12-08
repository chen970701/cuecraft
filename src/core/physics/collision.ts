import { cross, dot, type Vec3 } from '../math/vec';
import type { PhysicsParams } from './params';
import type { BallState } from './types';
import { updateMotionState } from './motion';

/**
 * 球-球碰撞：法向冲量（恢复系数）+ 接触点相对表面速度的库仑摩擦冲量。
 * 摩擦冲量同时作用于线速度与角速度，因此自然产生：
 *   - 投掷效应（throw）：加塞或切球时目标球偏离几何瞄准线
 *   - 旋转传递：母球的侧旋/高低杆会部分转移到目标球
 * 返回法向接近速度（用于事件记录与音效），未发生碰撞时返回 0。
 */
export function resolveBallBall(a: BallState, b: BallState, p: PhysicsParams): number {
  const R = p.ballRadius;
  let nx = b.x - a.x;
  let ny = b.y - a.y;
  let dist = Math.hypot(nx, ny);
  if (dist < 1e-9) {
    nx = 1;
    ny = 0;
    dist = 1e-9;
  } else {
    nx /= dist;
    ny /= dist;
  }

  // 重叠时先把两球分开到刚好相切，避免重复求解
  const overlap = 2 * R - dist;
  if (overlap > 0) {
    a.x -= (nx * overlap) / 2;
    a.y -= (ny * overlap) / 2;
    b.x += (nx * overlap) / 2;
    b.y += (ny * overlap) / 2;
  }

  const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; // < 0 表示正在接近
  if (vn >= -1e-9) return 0;

  const m = p.ballMass;
  const inertia = 0.4 * m * R * R; // 实心球 I = 2/5 m R²
  const n: Vec3 = { x: nx, y: ny, z: 0 };

  // 接触点相对表面速度（a 相对 b）
  const ra: Vec3 = { x: nx * R, y: ny * R, z: 0 };
  const rb: Vec3 = { x: -nx * R, y: -ny * R, z: 0 };
  const va: Vec3 = { x: a.vx, y: a.vy, z: 0 };
  const vb: Vec3 = { x: b.vx, y: b.vy, z: 0 };
  const wa: Vec3 = { x: a.wx, y: a.wy, z: a.wz };
  const wb: Vec3 = { x: b.wx, y: b.wy, z: b.wz };

  const sa = cross(wa, ra);
  const sb = cross(wb, rb);
  const srel: Vec3 = {
    x: va.x + sa.x - (vb.x + sb.x),
    y: va.y + sa.y - (vb.y + sb.y),
    z: sa.z - sb.z,
  };
  const sn = dot(srel, n);
  const st: Vec3 = { x: srel.x - sn * n.x, y: srel.y - sn * n.y, z: srel.z - sn * n.z };
  const stLen = Math.hypot(st.x, st.y, st.z);

  // 法向冲量
  const jn = (-(1 + p.restitutionBall) * vn) / (2 / m);

  // 切向冲量：库仑上限 μ·Jn 与"刚好消除相对滑动"两者取小
  let jt = 0;
  let tx = 0;
  let ty = 0;
  let tz = 0;
  if (stLen > 1e-12) {
    const stick = stLen / ((7 / 2) * (2 / m));
    jt = Math.min(p.frictionBall * jn, stick);
    tx = st.x / stLen;
    ty = st.y / stLen;
    tz = st.z / stLen;
  }

  // 作用在 a 上的冲量为 −J，作用在 b 上的为 +J
  const ja: Vec3 = { x: -jn * nx - jt * tx, y: -jn * ny - jt * ty, z: -jt * tz };
  const jb: Vec3 = { x: jn * nx + jt * tx, y: jn * ny + jt * ty, z: jt * tz };

  a.vx += ja.x / m;
  a.vy += ja.y / m;
  b.vx += jb.x / m;
  b.vy += jb.y / m;

  const dwa = cross(ra, ja);
  const dwb = cross(rb, jb);
  a.wx += dwa.x / inertia;
  a.wy += dwa.y / inertia;
  a.wz += dwa.z / inertia;
  b.wx += dwb.x / inertia;
  b.wy += dwb.y / inertia;
  b.wz += dwb.z / inertia;

  updateMotionState(a, p);
  updateMotionState(b, p);

  return -vn;
}

/**
 * 球-库边碰撞。接触点取在库边鼻线高度（高于球心 cushionContactHeight·R），
 * 因此法向冲量会对球产生力矩，高低杆与左右塞会真实改变反弹角度与反弹速度。
 * 返回法向接近速度，未发生碰撞时返回 0。
 */
export function resolveBallCushion(b: BallState, nx: number, ny: number, p: PhysicsParams): number {
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= -1e-9) return 0;

  const R = p.ballRadius;
  const m = p.ballMass;
  const inertia = 0.4 * m * R * R;
  const k = p.cushionContactHeight;

  // 接触点相对球心：r = R · normalize(−n + k·ẑ)
  const rl = Math.hypot(1, k);
  const r: Vec3 = { x: (-nx / rl) * R, y: (-ny / rl) * R, z: (k / rl) * R };

  const v: Vec3 = { x: b.vx, y: b.vy, z: 0 };
  const w: Vec3 = { x: b.wx, y: b.wy, z: b.wz };
  const wr = cross(w, r);
  const vc: Vec3 = { x: v.x + wr.x, y: v.y + wr.y, z: wr.z };

  const vcn = vc.x * nx + vc.y * ny;
  const vt: Vec3 = { x: vc.x - vcn * nx, y: vc.y - vcn * ny, z: vc.z };
  const vtLen = Math.hypot(vt.x, vt.y, vt.z);

  const jn = -(1 + p.restitutionCushion) * vn * m;
  let jt = 0;
  let tx = 0;
  let ty = 0;
  let tz = 0;
  if (vtLen > 1e-12) {
    const stick = (vtLen * 2 * m) / 7;
    jt = Math.min(p.frictionCushion * jn, stick);
    tx = vt.x / vtLen;
    ty = vt.y / vtLen;
    tz = vt.z / vtLen;
  }

  const j: Vec3 = { x: jn * nx - jt * tx, y: jn * ny - jt * ty, z: -jt * tz };

  b.vx += j.x / m;
  b.vy += j.y / m;

  const dw = cross(r, j);
  b.wx += dw.x / inertia;
  b.wy += dw.y / inertia;
  b.wz += dw.z / inertia;

  updateMotionState(b, p);

  return -vn;
}
