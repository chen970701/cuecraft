import {
  BilliardSimulation,
  buildTableGeometry,
  createBall,
  type BallState,
  type PhysicsParams,
} from '@/core/physics';
import { GAME_SPECS, type GameType } from '@/core/specs/tables';
import { rackForGame } from '@/core/specs/balls';

export interface Placement {
  id: number;
  x: number;
  y: number;
}

export function makeSim(
  game: GameType,
  placements: Placement[],
  overrides: Partial<PhysicsParams> = {},
): BilliardSimulation {
  const spec = GAME_SPECS[game];
  const geometry = buildTableGeometry(spec.dimensions);
  const params: PhysicsParams = { ...spec.physics, ...overrides };
  const balls = placements.map((p) => createBall(p.id, p.x, p.y));
  return new BilliardSimulation(geometry, params, balls);
}

/** 无摩擦、无自旋衰减的参数：用于隔离验证碰撞几何与动量 */
export const FRICTIONLESS: Partial<PhysicsParams> = {
  muSlide: 0,
  muRoll: 0,
  spinDecay: 0,
  stopSpeed: 0,
};

export function setVelocity(b: BallState, vx: number, vy: number, wx = 0, wy = 0, wz = 0): void {
  b.vx = vx;
  b.vy = vy;
  b.wx = wx;
  b.wy = wy;
  b.wz = wz;
  b.state = 'sliding';
}

/** 模拟"渲染帧循环"：以固定步长累加器推进，直到全部静止 */
export function simulateFrames(sim: BilliardSimulation, frameDt: number, maxTime = 60): number {
  const dt = sim.params.fixedDt;
  let acc = 0;
  let elapsed = 0;
  while (!sim.isAtRest() && elapsed < maxTime) {
    acc += frameDt;
    while (acc >= dt) {
      sim.step();
      acc -= dt;
    }
    elapsed += frameDt;
  }
  return elapsed;
}

export function snapshot(sim: BilliardSimulation): string {
  return JSON.stringify(
    sim.balls.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      wx: b.wx,
      wy: b.wy,
      wz: b.wz,
      state: b.state,
      pocketed: b.pocketed,
      pocketId: b.pocketId,
      out: b.out,
    })),
  );
}

export function kineticEnergy(sim: BilliardSimulation): number {
  const m = sim.params.ballMass;
  const R = sim.params.ballRadius;
  const I = 0.4 * m * R * R;
  let e = 0;
  for (const b of sim.balls) {
    if (b.pocketed || b.out) continue;
    e += 0.5 * m * (b.vx * b.vx + b.vy * b.vy);
    e += 0.5 * I * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
  }
  return e;
}

export function fullRackSim(game: GameType, overrides: Partial<PhysicsParams> = {}): BilliardSimulation {
  const spec = GAME_SPECS[game];
  const placements: Placement[] = [
    { id: 0, x: spec.cueBallStart.x, y: spec.cueBallStart.y },
    ...rackForGame(game, spec),
  ];
  return makeSim(game, placements, overrides);
}
