import { resolveBallBall, resolveBallCushion } from './collision';
import { advanceBall, updateMotionState } from './motion';
import type { PhysicsParams } from './params';
import type { Pocket, RailSegment, TableGeometry } from './table';
import { isBallActive, type BallState, type PhysicsEvent } from './types';
import type { CueImpact } from './cue';

type PendingEvent =
  | { t: number; type: 'ball-ball'; i: number; j: number }
  | { t: number; type: 'rail'; i: number; rail: RailSegment }
  | { t: number; type: 'jaw'; i: number; x: number; y: number; railId: string }
  | { t: number; type: 'pocket'; i: number; pocket: Pocket };

/**
 * 台球物理引擎。
 *
 * - 固定步长 fixedDt，步内以解析碰撞时刻（TOI）细分；
 * - 渲染帧率只决定"一帧执行多少个固定步"，不改变任何一步的计算，
 *   因此同一杆在不同帧率下结果逐位一致；
 * - 引擎不依赖任何渲染 / DOM 代码，可直接在 Node 中运行与测试。
 */
export class BilliardSimulation {
  readonly geometry: TableGeometry;
  readonly params: PhysicsParams;
  balls: BallState[];
  time = 0;
  events: PhysicsEvent[] = [];

  constructor(geometry: TableGeometry, params: PhysicsParams, balls: BallState[]) {
    this.geometry = geometry;
    this.params = params;
    this.balls = balls;
    for (const b of balls) updateMotionState(b, params);
  }

  getBall(id: number): BallState | undefined {
    return this.balls.find((b) => b.id === id);
  }

  /** 推进一个固定步长 */
  step(): void {
    let remaining = this.params.fixedDt;
    let guard = 0;

    while (remaining > 1e-12) {
      if (guard++ > 64) {
        this.advanceMotion(remaining);
        this.time += remaining;
        remaining = 0;
        break;
      }
      const ev = this.findNextEvent(remaining);
      if (!ev) {
        this.advanceMotion(remaining);
        this.time += remaining;
        remaining = 0;
        break;
      }
      if (ev.t > 0) {
        this.advanceMotion(ev.t);
        this.time += ev.t;
        remaining -= ev.t;
      }
      this.applyEvent(ev);
    }

    this.checkOutOfBounds();
  }

  /** 推进若干个固定步长（与帧率无关） */
  advanceSteps(steps: number): void {
    for (let i = 0; i < steps; i++) this.step();
  }

  /** 一直推进到所有球静止，返回消耗的模拟时间 */
  runToRest(maxTime = 120): number {
    const start = this.time;
    while (!this.isAtRest() && this.time - start < maxTime) this.step();
    return this.time - start;
  }

  isAtRest(): boolean {
    return this.balls.every((b) => !isBallActive(b) || b.state === 'rest');
  }

  /** 给母球施加击球冲击 */
  strike(cueBallId: number, impact: CueImpact): void {
    const b = this.getBall(cueBallId);
    if (!b || !isBallActive(b)) return;
    b.vx = impact.vx;
    b.vy = impact.vy;
    b.wx = impact.wx;
    b.wy = impact.wy;
    b.wz = impact.wz;
    updateMotionState(b, this.params);
  }

  /** 摆放球（自由球 / 复位） */
  placeBall(id: number, x: number, y: number): void {
    const b = this.getBall(id);
    if (!b) return;
    b.x = x;
    b.y = y;
    b.vx = 0;
    b.vy = 0;
    b.wx = 0;
    b.wy = 0;
    b.wz = 0;
    b.pocketed = false;
    b.pocketId = null;
    b.out = false;
    b.state = 'rest';
  }

  clearEvents(): void {
    this.events = [];
  }

  private advanceMotion(t: number): void {
    for (const b of this.balls) {
      if (isBallActive(b)) advanceBall(b, t, this.params);
    }
  }

  private findNextEvent(maxT: number): PendingEvent | null {
    const R = this.params.ballRadius;
    const balls = this.balls;
    let best: PendingEvent | null = null;
    let bestT = maxT;

    const consider = (ev: PendingEvent): void => {
      if (ev.t <= bestT) {
        if (best === null || ev.t < bestT) {
          best = ev;
          bestT = ev.t;
        }
      }
    };

    // 球-球
    for (let i = 0; i < balls.length; i++) {
      const bi = balls[i];
      if (!isBallActive(bi)) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const bj = balls[j];
        if (!isBallActive(bj)) continue;
        const dx = bj.x - bi.x;
        const dy = bj.y - bi.y;
        const dvx = bj.vx - bi.vx;
        const dvy = bj.vy - bi.vy;
        const dist2 = dx * dx + dy * dy;
        const rr = 4 * R * R;
        const b = dx * dvx + dy * dvy;

        if (dist2 < rr) {
          if (b < 0) consider({ t: 0, type: 'ball-ball', i, j });
          continue;
        }
        const a = dvx * dvx + dvy * dvy;
        if (a < 1e-14 || b >= 0) continue;
        const c = dist2 - rr;
        const disc = b * b - a * c;
        if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / a;
        if (t >= 0) consider({ t, type: 'ball-ball', i, j });
      }
    }

    // 球-库边 / 袋角端点 / 球袋
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!isBallActive(b)) continue;
      const speed2 = b.vx * b.vx + b.vy * b.vy;
      if (speed2 < 1e-14) continue;

      for (const rail of this.geometry.rails) {
        const dn = (b.x - rail.ax) * rail.nx + (b.y - rail.ay) * rail.ny;
        const vn = b.vx * rail.nx + b.vy * rail.ny;
        if (vn < 0) {
          const sx = rail.bx - rail.ax;
          const sy = rail.by - rail.ay;
          const len2 = sx * sx + sy * sy;
          if (dn < R) {
            // 已越过鼻线：只有当球心投影仍落在线段范围内才算碰到库边，
            // 否则球位于袋口缺口内，不能与"无限延长的库边线"发生碰撞
            const s = ((b.x - rail.ax) * sx + (b.y - rail.ay) * sy) / len2;
            if (s >= 0 && s <= 1) consider({ t: 0, type: 'rail', i, rail });
          } else {
            const t = (R - dn) / vn;
            if (t <= bestT) {
              const px = b.x + b.vx * t;
              const py = b.y + b.vy * t;
              const s = ((px - rail.ax) * sx + (py - rail.ay) * sy) / len2;
              if (s >= 0 && s <= 1) consider({ t, type: 'rail', i, rail });
            }
          }
        }

        // 袋角端点（视作半径为 0 的点接触）
        for (const [ex, ey] of [
          [rail.ax, rail.ay],
          [rail.bx, rail.by],
        ]) {
          const dx = b.x - ex;
          const dy = b.y - ey;
          const dist2 = dx * dx + dy * dy;
          const bb = dx * b.vx + dy * b.vy;
          if (dist2 < R * R) {
            if (bb < 0) consider({ t: 0, type: 'jaw', i, x: ex, y: ey, railId: rail.id });
            continue;
          }
          if (bb >= 0) continue;
          const c = dist2 - R * R;
          const disc = bb * bb - speed2 * c;
          if (disc < 0) continue;
          const t = (-bb - Math.sqrt(disc)) / speed2;
          if (t >= 0) consider({ t, type: 'jaw', i, x: ex, y: ey, railId: rail.id });
        }
      }

      for (const pocket of this.geometry.pockets) {
        const dx = b.x - pocket.x;
        const dy = b.y - pocket.y;
        const dist2 = dx * dx + dy * dy;
        const r2 = pocket.radius * pocket.radius;
        if (dist2 < r2) {
          consider({ t: 0, type: 'pocket', i, pocket });
          continue;
        }
        const bb = dx * b.vx + dy * b.vy;
        if (bb >= 0) continue;
        const c = dist2 - r2;
        const disc = bb * bb - speed2 * c;
        if (disc < 0) continue;
        const t = (-bb - Math.sqrt(disc)) / speed2;
        if (t >= 0) consider({ t, type: 'pocket', i, pocket });
      }
    }

    return best;
  }

  private applyEvent(ev: PendingEvent): void {
    const p = this.params;
    switch (ev.type) {
      case 'ball-ball': {
        const a = this.balls[ev.i];
        const b = this.balls[ev.j];
        const speed = resolveBallBall(a, b, p);
        if (speed > 0) {
          this.events.push({ kind: 'ball-ball', time: this.time, a: a.id, b: b.id, speed });
        }
        break;
      }
      case 'rail': {
        const b = this.balls[ev.i];
        const speed = resolveBallCushion(b, ev.rail.nx, ev.rail.ny, p);
        if (speed > 0) {
          this.events.push({ kind: 'ball-cushion', time: this.time, ball: b.id, rail: ev.rail.id, speed });
        }
        break;
      }
      case 'jaw': {
        const b = this.balls[ev.i];
        const dx = b.x - ev.x;
        const dy = b.y - ev.y;
        const d = Math.hypot(dx, dy) || 1;
        const speed = resolveBallCushion(b, dx / d, dy / d, p);
        if (speed > 0) {
          this.events.push({
            kind: 'ball-cushion',
            time: this.time,
            ball: b.id,
            rail: `${ev.railId}:jaw`,
            speed,
          });
        }
        break;
      }
      case 'pocket': {
        const b = this.balls[ev.i];
        const speed = Math.hypot(b.vx, b.vy);
        b.pocketed = true;
        b.pocketId = ev.pocket.id;
        b.vx = 0;
        b.vy = 0;
        b.wx = 0;
        b.wy = 0;
        b.wz = 0;
        b.state = 'rest';
        this.events.push({ kind: 'pocket', time: this.time, ball: b.id, pocket: ev.pocket.id, speed });
        break;
      }
    }
  }

  private checkOutOfBounds(): void {
    const margin = this.params.ballRadius * 1.5;
    const { halfLength, halfWidth } = this.geometry;
    for (const b of this.balls) {
      if (!isBallActive(b)) continue;
      if (Math.abs(b.x) > halfLength + margin || Math.abs(b.y) > halfWidth + margin) {
        b.out = true;
        b.vx = 0;
        b.vy = 0;
        b.wx = 0;
        b.wy = 0;
        b.wz = 0;
        b.state = 'rest';
        this.events.push({ kind: 'out', time: this.time, ball: b.id });
      }
    }
  }
}
