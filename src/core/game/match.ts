import {
  BilliardSimulation,
  buildTableGeometry,
  computeCueImpact,
  createBall,
  type BallState,
  type CueImpact,
  type PhysicsEvent,
  type ShotIntent,
  type TableGeometry,
} from '../physics';
import {
  buildShotReport,
  createRuleEngine,
  type BallInHand,
  type DecisionInput,
  type RuleEngine,
  type ShotOutcome,
  type ShotReport,
  type TableSnapshot,
} from '../rules';
import { rackForGame } from '../specs/balls';
import { GAME_SPECS, type GameSpec, type GameType } from '../specs/tables';

export type MatchMode = 'practice' | 'versus';
export type MatchPhase = 'aiming' | 'simulating' | 'decision' | 'over';

export interface MatchConfig {
  game: GameType;
  mode: MatchMode;
  players: [string, string];
}

export interface MatchResult {
  game: GameType;
  mode: MatchMode;
  players: [string, string];
  winner: number | null;
  score: [number, number];
  shots: [number, number];
  startedAt: number;
  finishedAt: number;
  durationMs: number;
}

interface BallSnapshot {
  id: number;
  x: number;
  y: number;
  pocketed: boolean;
  pocketId: number | null;
  out: boolean;
}

/**
 * 比赛控制器：把物理引擎、规则引擎和摆球/复位逻辑串起来。
 * 不依赖任何渲染或 DOM 代码，可在 Node 中完整跑完一局。
 */
export class Match {
  readonly config: MatchConfig;
  readonly spec: GameSpec;
  readonly geometry: TableGeometry;
  readonly sim: BilliardSimulation;
  readonly engine: RuleEngine;
  phase: MatchPhase = 'aiming';
  startedAt: number;
  finishedAt: number | null = null;
  lastOutcome: ShotOutcome | null = null;
  lastReport: ShotReport | null = null;

  private accumulator = 0;
  private eventCursor = 0;
  private preShot: BallSnapshot[] = [];

  constructor(config: MatchConfig, now = Date.now()) {
    this.config = config;
    this.spec = GAME_SPECS[config.game];
    this.geometry = buildTableGeometry(this.spec.dimensions);
    const balls: BallState[] = [
      createBall(0, this.spec.cueBallStart.x, this.spec.cueBallStart.y),
      ...rackForGame(config.game, this.spec).map((p) => createBall(p.id, p.x, p.y)),
    ];
    this.sim = new BilliardSimulation(this.geometry, this.spec.physics, balls);
    this.engine = createRuleEngine(config.game, this.spec, config.mode);
    this.startedAt = now;
  }

  get cueBall(): BallState {
    return this.sim.getBall(0)!;
  }

  get currentPlayer(): number {
    return this.engine.currentPlayer;
  }

  get ballInHand(): BallInHand {
    return this.engine.ballInHand;
  }

  get isOver(): boolean {
    return this.phase === 'over';
  }

  tableSnapshot(): TableSnapshot {
    const objects = this.sim.balls
      .filter((b) => b.id !== 0 && !b.pocketed && !b.out)
      .map((b) => ({ id: b.id, x: b.x, y: b.y }));
    const cue = this.cueBall;
    const cueBall = cue.pocketed || cue.out ? null : { x: cue.x, y: cue.y };
    return { objects, cueBall };
  }

  objective(): string {
    return this.engine.objective(this.tableSnapshot());
  }

  /** 校验母球是否可以放在指定位置 */
  canPlaceCueBall(x: number, y: number): boolean {
    if (this.engine.ballInHand === 'none') return false;
    const R = this.spec.dimensions.ballRadius;
    const { halfLength, halfWidth } = this.geometry;
    if (Math.abs(x) > halfLength - R || Math.abs(y) > halfWidth - R) return false;

    const mode = this.engine.ballInHand;
    if (mode === 'behindHeadString' && x > this.spec.headStringX) return false;
    if (mode === 'inD' && this.spec.snooker) {
      const { baulkLineX, dRadius } = this.spec.snooker;
      if (x > baulkLineX) return false;
      if (Math.hypot(x - baulkLineX, y) > dRadius) return false;
    }

    for (const b of this.sim.balls) {
      if (b.id === 0 || b.pocketed || b.out) continue;
      if (Math.hypot(b.x - x, b.y - y) < 2 * R + 1e-4) return false;
    }
    return true;
  }

  placeCueBall(x: number, y: number): boolean {
    if (!this.canPlaceCueBall(x, y)) return false;
    this.sim.placeBall(0, x, y);
    return true;
  }

  /** 击球：把击球意图转换为物理冲击并施加到母球 */
  shoot(intent: ShotIntent): CueImpact {
    const impact = computeCueImpact(intent, this.spec.physics);
    this.preShot = this.sim.balls.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      pocketed: b.pocketed,
      pocketId: b.pocketId,
      out: b.out,
    }));
    this.sim.clearEvents();
    this.eventCursor = 0;
    this.accumulator = 0;
    this.sim.strike(0, impact);
    this.phase = 'simulating';
    return impact;
  }

  /** 以渲染帧时间推进物理（内部使用固定步长累加器），返回本帧新产生的物理事件 */
  update(frameDt: number): PhysicsEvent[] {
    if (this.phase !== 'simulating') return [];
    const dt = this.spec.physics.fixedDt;
    this.accumulator += frameDt;
    let guard = 0;
    while (this.accumulator >= dt && guard++ < 2000) {
      this.sim.step();
      this.accumulator -= dt;
      if (this.sim.isAtRest()) break;
    }
    const events = this.sim.events.slice(this.eventCursor);
    this.eventCursor = this.sim.events.length;
    return events;
  }

  /** 是否所有球都已静止，可以裁判 */
  readyToAdjudicate(): boolean {
    return this.phase === 'simulating' && this.sim.isAtRest();
  }

  /** 物理静止后由规则系统自动裁判 */
  finishShot(): ShotOutcome {
    const report = buildShotReport(this.sim.events, 0);
    const table = this.tableSnapshot();
    const outcome = this.engine.evaluate(report, table);

    // 复位落袋 / 出界的球
    for (const r of outcome.respots) {
      const spot = this.findFreeSpot(r.x, r.y, r.ball);
      this.sim.placeBall(r.ball, spot.x, spot.y);
    }

    // 母球落袋或出界：先摆到默认位置，等待玩家摆放
    const cue = this.cueBall;
    if (cue.pocketed || cue.out) {
      const fallback = this.defaultCueBallSpot();
      this.sim.placeBall(0, fallback.x, fallback.y);
    }

    this.lastReport = report;
    this.lastOutcome = outcome;
    this.sim.clearEvents();
    this.eventCursor = 0;

    if (outcome.frameOver) {
      this.phase = 'over';
      this.finishedAt = Date.now();
    } else if (outcome.decision) {
      this.phase = 'decision';
    } else {
      this.phase = 'aiming';
    }
    return outcome;
  }

  resolveDecision(input: DecisionInput): ShotOutcome {
    const outcome = this.engine.resolveDecision(input);
    if (input.type === 'foulAndMiss' && input.choice === 'replay') {
      this.restorePreShot();
    }
    this.lastOutcome = outcome;
    this.phase = outcome.frameOver ? 'over' : 'aiming';
    if (outcome.frameOver && this.finishedAt === null) this.finishedAt = Date.now();
    return outcome;
  }

  concede(player: number): ShotOutcome {
    const outcome = this.engine.concede(player);
    this.lastOutcome = outcome;
    this.phase = 'over';
    this.finishedAt = Date.now();
    return outcome;
  }

  result(): MatchResult | null {
    if (this.phase !== 'over' || this.finishedAt === null) return null;
    return {
      game: this.config.game,
      mode: this.config.mode,
      players: this.config.players,
      winner: this.engine.winner,
      score: [...this.engine.score] as [number, number],
      shots: [...this.engine.shotCount] as [number, number],
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
      durationMs: this.finishedAt - this.startedAt,
    };
  }

  /** 找到不与其他球重叠的复位位置（沿长线向顶库方向移动） */
  private findFreeSpot(x: number, y: number, ballId: number): { x: number; y: number } {
    const R = this.spec.dimensions.ballRadius;
    const { halfLength, halfWidth } = this.geometry;
    const isFree = (px: number, py: number): boolean => {
      if (Math.abs(px) > halfLength - R || Math.abs(py) > halfWidth - R) return false;
      for (const b of this.sim.balls) {
        if (b.id === ballId || b.pocketed || b.out) continue;
        if (Math.hypot(b.x - px, b.y - py) < 2 * R + 1e-4) return false;
      }
      return true;
    };
    if (isFree(x, y)) return { x, y };
    const step = R * 0.25;
    for (let i = 1; i < 400; i++) {
      const forward = { x: x + i * step, y };
      if (isFree(forward.x, forward.y)) return forward;
      const backward = { x: x - i * step, y };
      if (isFree(backward.x, backward.y)) return backward;
    }
    return { x, y };
  }

  private defaultCueBallSpot(): { x: number; y: number } {
    const mode = this.engine.ballInHand;
    if (mode === 'inD' && this.spec.snooker) {
      return { x: this.spec.snooker.baulkLineX - 0.1, y: 0.1 };
    }
    if (mode === 'behindHeadString') {
      return this.findFreeSpot(this.spec.headStringX - 0.1, 0, 0);
    }
    return this.findFreeSpot(this.spec.headStringX - 0.1, 0, 0);
  }

  private restorePreShot(): void {
    for (const s of this.preShot) {
      const b = this.sim.getBall(s.id);
      if (!b) continue;
      b.x = s.x;
      b.y = s.y;
      b.pocketed = s.pocketed;
      b.pocketId = s.pocketId;
      b.out = s.out;
      b.vx = 0;
      b.vy = 0;
      b.wx = 0;
      b.wy = 0;
      b.wz = 0;
      b.state = 'rest';
    }
  }
}
