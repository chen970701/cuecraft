import type { GameSpec } from '../specs/tables';
import type {
  BallInHand,
  DecisionInput,
  Foul,
  PendingDecision,
  RuleEngine,
  ShotOutcome,
  ShotReport,
  TableSnapshot,
} from './types';

/**
 * 美式九球规则引擎
 * 依据：WPA《Rules of Play》第 5 章（2026-10-21 生效版）
 * 要点：
 *  - 开球母球置于开球线后，必须先碰 1 号球；合法开球须有球落袋或至少 4 颗目标球碰库；
 *  - 9 号球置于置球点（2025-09-15 起的新规），1 号球位于菱形顶点；
 *  - 每杆母球必须先碰到台面上号码最小的球；
 *  - 碰球后须有球落袋或有球碰库；
 *  - 合法打进 9 号球即胜（含开球）；
 *  - 犯规后对手获得全台自由球；9 号球在犯规时落袋须放回置球点；
 *  - 推杆（push out）仅可用于合法开球后的第一杆，且须事先声明；
 *    推杆时不受"先碰最小号球"和"碰球后须碰库"限制，杆后由对手决定谁打；
 *  - 同一局内连续三次犯规判负。
 */
export class NineBallEngine implements RuleEngine {
  readonly game = 'nineball' as const;
  currentPlayer = 0;
  ballInHand: BallInHand = 'behindHeadString';
  isBreakShot = true;
  frameOver = false;
  winner: number | null = null;
  score: [number, number] = [0, 0];
  shotCount: [number, number] = [0, 0];
  decision: PendingDecision | null = null;
  consecutiveFouls: [number, number] = [0, 0];

  private pushOutAvailable = false;
  private pushOutDeclared = false;

  constructor(private readonly spec: GameSpec) {}

  canPushOut(): boolean {
    return this.pushOutAvailable && !this.isBreakShot;
  }

  declarePushOut(): void {
    if (this.canPushOut()) this.pushOutDeclared = true;
  }

  nominateFreeBall(): void {
    /* 九球无自由球提名 */
  }

  evaluate(report: ShotReport, table: TableSnapshot): ShotOutcome {
    const player = this.currentPlayer;
    const opponent = 1 - player;
    const wasBreak = this.isBreakShot;
    const wasPushOut = this.pushOutDeclared;
    this.shotCount[player] += 1;
    this.isBreakShot = false;
    this.pushOutDeclared = false;

    const onTable = table.objects.map((o) => o.id);
    const lowest = onTable.length > 0 ? Math.min(...onTable) : null;
    const potted = report.pocketed.map((p) => p.ball).filter((id) => id !== 0);
    const ninePotted = potted.includes(9);

    const fouls: Foul[] = [];
    if (report.cueBallPocketed || report.cueBallOut) {
      fouls.push({ code: 'cue-ball-lost', reason: '母球落袋或离开球台' });
    }
    if (report.ballsOut.length > 0) {
      fouls.push({ code: 'ball-out', reason: '有球离开球台' });
    }
    if (wasBreak) {
      if (report.firstContact !== 1) {
        fouls.push({ code: 'break-wrong-first', reason: '开球时母球必须先碰 1 号球' });
      }
      const objectCushions = report.cushionBalls.filter((id) => id !== 0).length;
      if (potted.length === 0 && objectCushions < 4) {
        fouls.push({
          code: 'illegal-break',
          reason: '合法开球须有球落袋或至少 4 颗目标球碰库',
        });
      }
    } else if (!wasPushOut) {
      if (report.firstContact === null) {
        fouls.push({ code: 'no-contact', reason: '母球没有碰到任何球' });
      } else if (lowest !== null && report.firstContact !== lowest) {
        fouls.push({
          code: 'wrong-first',
          reason: `母球必须先碰到台面上号码最小的球（${lowest} 号球）`,
        });
      }
      if (
        report.firstContact !== null &&
        potted.length === 0 &&
        report.cushionAfterContact.length === 0
      ) {
        fouls.push({ code: 'no-cushion', reason: '碰球后没有球落袋，也没有球碰到库边' });
      }
    }

    const respots: ShotOutcome['respots'] = [];
    const footSpot = { x: this.spec.footSpotX, y: 0 };
    let frameOver = false;
    let winner: number | null = null;
    let message = '';

    // 9 号球
    if (ninePotted || report.ballsOut.includes(9)) {
      if (wasBreak || fouls.length > 0 || wasPushOut) {
        if (fouls.length === 0 && !wasPushOut) {
          // 合法开球直接打进 9 号球 → 胜
          frameOver = true;
          winner = player;
          message = '开球合法打进 9 号球，获胜！';
        } else {
          respots.push({ ball: 9, ...footSpot });
          message = '9 号球放回置球点。';
        }
      } else {
        frameOver = true;
        winner = player;
        message = '合法打进 9 号球，获胜！';
      }
    }

    // 连续犯规
    if (!frameOver) {
      if (fouls.length > 0) this.consecutiveFouls[player] += 1;
      else this.consecutiveFouls[player] = 0;
      if (this.consecutiveFouls[player] >= 3) {
        frameOver = true;
        winner = opponent;
        message = '同一局内连续三次犯规，判负。';
      }
    }

    // 推杆机会：仅在合法开球之后的一杆
    this.pushOutAvailable = wasBreak && fouls.length === 0;

    let nextPlayer = player;
    let decision: PendingDecision | null = null;
    let ballInHand: BallInHand = 'none';

    if (!frameOver) {
      if (wasPushOut) {
        decision = {
          type: 'pushOut',
          player: opponent,
          message: '对手打了一杆推杆，请选择由谁击球。',
        };
        nextPlayer = opponent;
      } else if (fouls.length > 0) {
        nextPlayer = opponent;
        ballInHand = 'anywhere';
      } else if (potted.length > 0) {
        nextPlayer = player;
      } else {
        nextPlayer = opponent;
      }
      if (report.cueBallPocketed && ballInHand === 'none') ballInHand = 'anywhere';
    }

    if (fouls.length === 0) this.score[player] += potted.length;

    if (fouls.length > 0 && !frameOver) {
      message = `犯规：${fouls.map((f) => f.reason).join('；')}。对手获得自由球。`;
    } else if (!frameOver && !message) {
      message =
        nextPlayer === player
          ? `打进 ${potted.join('、')} 号球，继续击球。`
          : '未进球，交换击球权。';
    }

    this.currentPlayer = frameOver ? this.currentPlayer : nextPlayer;
    this.ballInHand = ballInHand;
    this.decision = decision;
    if (frameOver) {
      this.frameOver = true;
      this.winner = winner;
    }

    return {
      fouls,
      nextPlayer: frameOver ? (winner ?? player) : nextPlayer,
      ballInHand,
      respots,
      points: [],
      penalties: [],
      frameOver,
      winner,
      message,
      decision,
    };
  }

  resolveDecision(input: DecisionInput): ShotOutcome {
    if (input.type === 'pushOut' && this.decision?.type === 'pushOut') {
      const decider = this.decision.player;
      const pusher = 1 - decider;
      this.currentPlayer = input.playSelf ? decider : pusher;
      this.decision = null;
      this.pushOutAvailable = false;
      return {
        fouls: [],
        nextPlayer: this.currentPlayer,
        ballInHand: this.ballInHand,
        respots: [],
        points: [],
        penalties: [],
        frameOver: false,
        winner: null,
        message: input.playSelf ? '由你击球。' : '由推杆方继续击球。',
        decision: null,
      };
    }
    return {
      fouls: [],
      nextPlayer: this.currentPlayer,
      ballInHand: this.ballInHand,
      respots: [],
      points: [],
      penalties: [],
      frameOver: this.frameOver,
      winner: this.winner,
      message: '',
      decision: this.decision,
    };
  }

  objective(table: TableSnapshot): string {
    if (this.isBreakShot) return '开球：母球置于开球线后，必须先碰 1 号球';
    const ids = table.objects.map((o) => o.id);
    const lowest = ids.length > 0 ? Math.min(...ids) : null;
    if (lowest === null) return '台面已无目标球';
    return `必须先碰到 ${lowest} 号球；合法打进 9 号球即获胜`;
  }

  concede(player: number): ShotOutcome {
    this.frameOver = true;
    this.winner = 1 - player;
    return {
      fouls: [],
      nextPlayer: this.currentPlayer,
      ballInHand: 'none',
      respots: [],
      points: [],
      penalties: [],
      frameOver: true,
      winner: this.winner,
      message: `${player === 0 ? '玩家一' : '玩家二'}认输。`,
      decision: null,
    };
  }
}
