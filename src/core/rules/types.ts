import type { PhysicsEvent } from '../physics/types';
import type { GameType } from '../specs/tables';

export interface Foul {
  code: string;
  reason: string;
}

export type BallInHand = 'none' | 'anywhere' | 'behindHeadString' | 'inD';

export interface Respot {
  ball: number;
  x: number;
  y: number;
}

/** 击球结束后的台面快照 */
export interface TableSnapshot {
  objects: { id: number; x: number; y: number }[];
  cueBall: { x: number; y: number } | null;
}

/** 物理事件整理后的击球报告，供规则系统使用 */
export interface ShotReport {
  events: PhysicsEvent[];
  /** 母球首次碰到的球；未碰到任何球为 null */
  firstContact: number | null;
  /** 母球碰到的所有球，按时间顺序 */
  cueContacts: number[];
  /** 落袋记录，按时间顺序 */
  pocketed: { ball: number; pocket: number; time: number }[];
  /** 首次球球碰撞之后碰到库边的球 */
  cushionAfterContact: number[];
  /** 整杆中碰到过库边的球 */
  cushionBalls: number[];
  /** 母球是否先碰库边再碰球 */
  cueHitCushionFirst: boolean;
  cueBallPocketed: boolean;
  cueBallOut: boolean;
  /** 离开球台的目标球 */
  ballsOut: number[];
}

export interface PendingDecision {
  type: 'pushOut' | 'foulAndMiss' | 'freeBall';
  /** 由哪位玩家决定 */
  player: number;
  message: string;
}

export type DecisionInput =
  | { type: 'pushOut'; playSelf: boolean }
  | { type: 'foulAndMiss'; choice: 'play' | 'replay' }
  | { type: 'freeBall'; ball: number | null };

export interface ShotOutcome {
  fouls: Foul[];
  nextPlayer: number;
  ballInHand: BallInHand;
  respots: Respot[];
  /** 得分（斯诺克） */
  points: { player: number; points: number }[];
  /** 罚分（斯诺克），加给对手 */
  penalties: { player: number; points: number }[];
  frameOver: boolean;
  winner: number | null;
  message: string;
  decision: PendingDecision | null;
}

export interface RuleEngine {
  readonly game: GameType;
  currentPlayer: number;
  ballInHand: BallInHand;
  isBreakShot: boolean;
  frameOver: boolean;
  winner: number | null;
  score: [number, number];
  shotCount: [number, number];
  decision: PendingDecision | null;
  evaluate(report: ShotReport, table: TableSnapshot): ShotOutcome;
  resolveDecision(input: DecisionInput): ShotOutcome;
  /** 当前击球目标说明 */
  objective(table: TableSnapshot): string;
  canPushOut(): boolean;
  declarePushOut(): void;
  nominateFreeBall(ball: number | null): void;
  /** 认输 */
  concede(player: number): ShotOutcome;
}
