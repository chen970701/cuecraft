import type { GameSpec, GameType } from '../specs/tables';
import type {
  BallInHand,
  DecisionInput,
  PendingDecision,
  RuleEngine,
  ShotOutcome,
  ShotReport,
  TableSnapshot,
} from './types';

/**
 * 单人自由练习：不执行正式比赛犯规规则。
 * - 任何球都可以击打，母球落袋后重新摆回台面；
 * - 记录总击球次数，全部目标球打进后结束并给出成绩。
 */
export class PracticeEngine implements RuleEngine {
  readonly game: GameType;
  currentPlayer = 0;
  ballInHand: BallInHand;
  isBreakShot = true;
  frameOver = false;
  winner: number | null = null;
  score: [number, number] = [0, 0];
  shotCount: [number, number] = [0, 0];
  decision: PendingDecision | null = null;
  /** 已打进的目标球总数 */
  pottedTotal = 0;

  constructor(private readonly spec: GameSpec) {
    this.game = spec.game;
    this.ballInHand = spec.game === 'snooker' ? 'inD' : 'behindHeadString';
  }

  evaluate(report: ShotReport, table: TableSnapshot): ShotOutcome {
    this.shotCount[0] += 1;
    this.isBreakShot = false;

    const potted = report.pocketed.map((p) => p.ball).filter((id) => id !== 0);
    const removed = potted.length + report.ballsOut.length;
    this.pottedTotal += removed;
    this.score[0] = this.pottedTotal;

    const remaining = table.objects.length;
    const frameOver = remaining === 0;
    const cueLost = report.cueBallPocketed || report.cueBallOut;
    const ballInHand: BallInHand = cueLost
      ? this.spec.game === 'snooker'
        ? 'inD'
        : 'anywhere'
      : 'none';

    let message = '';
    if (frameOver) {
      message = `全部目标球已清台！共用了 ${this.shotCount[0]} 杆。`;
    } else if (cueLost) {
      message = '母球落袋，已重新摆回台面。';
    } else if (potted.length > 0) {
      message = `打进 ${potted.join('、')} 号球，剩余 ${remaining} 颗。`;
    } else {
      message = `未进球，剩余 ${remaining} 颗。`;
    }

    this.ballInHand = ballInHand;
    this.frameOver = frameOver;
    this.winner = frameOver ? 0 : null;

    return {
      fouls: [],
      nextPlayer: 0,
      ballInHand,
      respots: [],
      points: [],
      penalties: [],
      frameOver,
      winner: this.winner,
      message,
      decision: null,
    };
  }

  resolveDecision(input: DecisionInput): ShotOutcome {
    void input;
    return {
      fouls: [],
      nextPlayer: 0,
      ballInHand: this.ballInHand,
      respots: [],
      points: [],
      penalties: [],
      frameOver: this.frameOver,
      winner: this.winner,
      message: '',
      decision: null,
    };
  }

  objective(table: TableSnapshot): string {
    if (this.isBreakShot) return '自由练习：可击打任意目标球';
    return `自由练习：剩余 ${table.objects.length} 颗目标球`;
  }

  canPushOut(): boolean {
    return false;
  }

  declarePushOut(): void {
    /* 练习模式无推杆 */
  }

  nominateFreeBall(): void {
    /* 练习模式无自由球 */
  }

  concede(): ShotOutcome {
    this.frameOver = true;
    this.winner = null;
    return {
      fouls: [],
      nextPlayer: 0,
      ballInHand: 'none',
      respots: [],
      points: [],
      penalties: [],
      frameOver: true,
      winner: null,
      message: '练习结束。',
      decision: null,
    };
  }
}
