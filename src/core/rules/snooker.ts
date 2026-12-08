import type { GameSpec } from '../specs/tables';
import { isSnookered } from './geometry';
import type {
  BallInHand,
  DecisionInput,
  Foul,
  PendingDecision,
  Respot,
  RuleEngine,
  ShotOutcome,
  ShotReport,
  TableSnapshot,
} from './types';

const COLOUR_NAMES: Record<number, string> = {
  16: '黄球',
  17: '绿球',
  18: '棕球',
  19: '蓝球',
  20: '粉球',
  21: '黑球',
};

export const ballValue = (id: number): number => (id >= 16 ? id - 14 : 1);
export const isRed = (id: number): boolean => id >= 1 && id <= 15;
export const isColour = (id: number): boolean => id >= 16 && id <= 21;
export const ballName = (id: number): string =>
  id === 0 ? '母球' : isRed(id) ? '红球' : (COLOUR_NAMES[id] ?? '球');

/**
 * 斯诺克规则引擎
 * 依据：WPBSA《斯诺克与英式台球官方规则》2024-25（2024 年 9 月发布）
 * 要点：
 *  - 母球置于 D 区开球；红球与彩球交替击打，红球清完后按黄→黑顺序清彩；
 *  - 红球在台时打进的彩球必须复位；清彩阶段彩球不再复位；
 *  - 母球必须先碰到"活球"（该打的那颗球）；
 *  - 犯规罚分：最低 4 分，涉及蓝/粉/黑或活球分值更高时取高者；
 *  - 母球落袋或出界后对手在 D 区获得手中球；
 *  - 罚失（Foul and a Miss）：未先碰到活球且无球落袋时判罚，对手可要求复位重打；
 *  - 自由球：犯规后上手方被斯诺克时，可指定任意球当作活球；
 *  - 只剩黑球且分差超过 7 分时本局结束；黑球入袋或犯规后若比分持平则重置黑球。
 *
 * 说明：本引擎对"罚失"采取保守自动判定（未碰到活球且无球落袋即判罚失），
 * 真实比赛中由裁判判断击球者是否尽力。
 */
export class SnookerEngine implements RuleEngine {
  readonly game = 'snooker' as const;
  currentPlayer = 0;
  ballInHand: BallInHand = 'inD';
  isBreakShot = true;
  frameOver = false;
  winner: number | null = null;
  score: [number, number] = [0, 0];
  shotCount: [number, number] = [0, 0];
  decision: PendingDecision | null = null;
  /** 当前活球：'red' 红球 / 'colour' 任意彩球 / 具体彩球 id（清彩阶段） */
  ballOn: 'red' | 'colour' | number = 'red';
  freeBallAvailable = false;
  private nominated: number | null = null;

  constructor(private readonly spec: GameSpec) {}

  canPushOut(): boolean {
    return false;
  }

  declarePushOut(): void {
    /* 斯诺克无推杆 */
  }

  nominateFreeBall(ball: number | null): void {
    if (this.freeBallAvailable) this.nominated = ball;
  }

  private spotOf(id: number): { x: number; y: number } {
    const spots = this.spec.snooker!.spots;
    switch (id) {
      case 16:
        return spots.yellow;
      case 17:
        return spots.green;
      case 18:
        return spots.brown;
      case 19:
        return spots.blue;
      case 20:
        return spots.pink;
      case 21:
        return spots.black;
      default:
        // 红球复位到金字塔顶点（紧贴粉球之后）
        return { x: spots.pink.x + 2 * this.spec.dimensions.ballRadius + 0.002, y: 0 };
    }
  }

  private nextColourOn(table: TableSnapshot): number | null {
    const colours = table.objects.map((o) => o.id).filter(isColour).sort((a, b) => a - b);
    return colours.length > 0 ? colours[0] : null;
  }

  private isBallOn(id: number): boolean {
    if (this.nominated !== null) return id === this.nominated || this.matchesBallOn(id);
    return this.matchesBallOn(id);
  }

  private matchesBallOn(id: number): boolean {
    if (this.ballOn === 'red') return isRed(id);
    if (this.ballOn === 'colour') return isColour(id);
    return id === this.ballOn;
  }

  private ballOnValue(): number {
    if (this.nominated !== null) {
      return this.ballOn === 'red' ? 1 : this.ballOn === 'colour' ? 4 : ballValue(this.ballOn);
    }
    return this.ballOn === 'red' ? 1 : this.ballOn === 'colour' ? 4 : ballValue(this.ballOn);
  }

  private describeBallOn(): string {
    if (this.nominated !== null) return `自由球指定的${ballName(this.nominated)}`;
    if (this.ballOn === 'red') return '红球';
    if (this.ballOn === 'colour') return '彩球';
    return ballName(this.ballOn);
  }

  evaluate(report: ShotReport, table: TableSnapshot): ShotOutcome {
    const player = this.currentPlayer;
    const opponent = 1 - player;
    this.shotCount[player] += 1;
    this.isBreakShot = false;

    const nominated = this.nominated;
    const ballOnBefore = this.ballOn;
    const potted = report.pocketed.map((p) => p.ball).filter((id) => id !== 0);
    const redsLeft = table.objects.filter((o) => isRed(o.id)).length;

    const fouls: Foul[] = [];
    let penalty = 4;
    const raise = (v: number): void => {
      penalty = Math.max(penalty, v);
    };

    if (report.cueBallPocketed || report.cueBallOut) {
      fouls.push({ code: 'cue-ball-lost', reason: '母球落袋或离开球台' });
      raise(this.ballOnValue());
    }
    if (report.firstContact === null) {
      fouls.push({ code: 'no-contact', reason: '母球没有碰到任何球' });
      raise(this.ballOnValue());
    } else if (!this.isBallOn(report.firstContact)) {
      fouls.push({
        code: 'wrong-first',
        reason: `母球必须先碰到${this.describeBallOn()}，实际先碰到${ballName(report.firstContact)}`,
      });
      raise(ballValue(report.firstContact));
      raise(this.ballOnValue());
    }

    // 落袋合法性：红球可多颗，彩球只能一颗且必须是活球
    let colourPotCount = 0;
    for (const id of potted) {
      let legal = false;
      if (nominated !== null) {
        legal = id === nominated || this.matchesBallOn(id);
      } else if (ballOnBefore === 'red') {
        legal = isRed(id);
      } else if (ballOnBefore === 'colour') {
        if (isColour(id) && colourPotCount === 0) legal = true;
        if (isColour(id)) colourPotCount += 1;
      } else {
        legal = id === ballOnBefore;
      }
      if (!legal) {
        fouls.push({
          code: 'wrong-pot',
          reason: `不该打进的${ballName(id)}落袋`,
        });
        raise(ballValue(id));
        raise(this.ballOnValue());
      }
    }
    if (report.ballsOut.length > 0) {
      fouls.push({ code: 'ball-out', reason: '有球离开球台' });
      raise(this.ballOnValue());
    }

    const respots: Respot[] = [];
    // 离开球台的球一律复位
    for (const id of report.ballsOut) {
      respots.push({ ball: id, ...this.spotOf(id) });
    }

    let points = 0;
    if (fouls.length === 0) {
      if (nominated !== null) {
        if (potted.includes(nominated)) {
          points += this.ballOnValue();
          respots.push({ ball: nominated, ...this.spotOf(nominated) });
        }
      } else if (ballOnBefore === 'red') {
        points += potted.filter(isRed).length;
      } else if (ballOnBefore === 'colour') {
        const c = potted.find(isColour);
        if (c !== undefined) {
          points += ballValue(c);
          respots.push({ ball: c, ...this.spotOf(c) });
        }
      } else {
        const c = potted.find((id) => id === ballOnBefore);
        if (c !== undefined) points += ballValue(c);
      }
      this.score[player] += points;
    }

    // 下一杆的活球
    let nextOn: 'red' | 'colour' | number;
    const nextColour = this.nextColourOn(table);
    if (fouls.length === 0 && points > 0) {
      if (nominated !== null || ballOnBefore === 'red') {
        nextOn = redsLeft > 0 ? 'colour' : (nextColour ?? 'red');
      } else if (ballOnBefore === 'colour') {
        nextOn = redsLeft > 0 ? 'red' : (nextColour ?? 'red');
      } else {
        nextOn = nextColour ?? 'red';
      }
    } else {
      nextOn = redsLeft > 0 ? 'red' : (nextColour ?? 'red');
    }

    let nextPlayer = player;
    let ballInHand: BallInHand = 'none';
    let decision: PendingDecision | null = null;
    let frameOver = false;
    let winner: number | null = null;
    let message = '';

    if (fouls.length > 0) {
      this.score[opponent] += penalty;
      nextPlayer = opponent;
      ballInHand = report.cueBallPocketed || report.cueBallOut ? 'inD' : 'none';
      nextOn = redsLeft > 0 ? 'red' : (nextColour ?? 'red');
      message = `犯规：${fouls.map((f) => f.reason).join('；')}。罚 ${penalty} 分。`;

      const failedToHitOn = report.firstContact === null || !this.isBallOn(report.firstContact);
      if (!failedToHitOn) {
        // 碰到了活球但仍犯规
      } else if (potted.length === 0) {
        decision = {
          type: 'foulAndMiss',
          player: opponent,
          message: '裁判判定罚失（Foul and a Miss），你可以自己击球，或要求对方复位重打。',
        };
      }
      if (ballInHand === 'none' && table.cueBall) {
        const targets = table.objects
          .filter((o) => this.isBallOn(o.id))
          .map((o) => ({ x: o.x, y: o.y }));
        const others = table.objects
          .filter((o) => !this.isBallOn(o.id))
          .map((o) => ({ x: o.x, y: o.y }));
        if (
          targets.length > 0 &&
          isSnookered(table.cueBall, targets, others, this.spec.dimensions.ballRadius)
        ) {
          this.freeBallAvailable = true;
          decision = {
            type: 'freeBall',
            player: opponent,
            message: '你被斯诺克，可指定任意一颗球当作活球（自由球），也可以放弃。',
          };
        }
      }
    } else if (points > 0) {
      nextPlayer = player;
      message = `打进${potted.map(ballName).join('、')}，得 ${points} 分。`;
    } else {
      nextPlayer = opponent;
      message = `未进球，交换击球权。`;
    }

    // 局末判定
    const onlyBlack = table.objects.length === 1 && table.objects[0].id === 21;
    const allGone = table.objects.length === 0;
    const diff = this.score[0] - this.score[1];
    if (allGone || (onlyBlack && Math.abs(diff) > 7)) {
      frameOver = true;
      winner = diff > 0 ? 0 : diff < 0 ? 1 : null;
      if (winner === null) {
        // 比分持平：重置黑球，由对手击打
        frameOver = false;
        respots.push({ ball: 21, ...this.spotOf(21) });
        nextPlayer = opponent;
        nextOn = 21;
        message = '比分持平，黑球重置，由对手击打。';
      } else {
        message += onlyBlack && !allGone ? ' 只剩黑球且分差超过 7 分，本局结束。' : '';
      }
    }

    this.nominated = null;
    this.freeBallAvailable = false;
    this.ballOn = nextOn;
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
      points: points > 0 ? [{ player, points }] : [],
      penalties: fouls.length > 0 ? [{ player: opponent, points: penalty }] : [],
      frameOver,
      winner,
      message,
      decision,
    };
  }

  resolveDecision(input: DecisionInput): ShotOutcome {
    const base: ShotOutcome = {
      fouls: [],
      nextPlayer: this.currentPlayer,
      ballInHand: this.ballInHand,
      respots: [],
      points: [],
      penalties: [],
      frameOver: this.frameOver,
      winner: this.winner,
      message: '',
      decision: null,
    };

    if (input.type === 'foulAndMiss' && this.decision?.type === 'foulAndMiss') {
      const decider = this.decision.player;
      if (input.choice === 'replay') {
        this.currentPlayer = 1 - decider;
        base.nextPlayer = this.currentPlayer;
        base.message = '已复位所有球，由原击球方重打。';
      } else {
        this.currentPlayer = decider;
        base.nextPlayer = decider;
        base.message = '由你击球。';
      }
      this.decision = null;
      base.decision = null;
      return base;
    }

    if (input.type === 'freeBall' && this.decision?.type === 'freeBall') {
      this.nominated = input.ball;
      this.decision = null;
      base.decision = null;
      base.message =
        input.ball === null
          ? '放弃自由球，按正常规则击球。'
          : `已指定${ballName(input.ball)}作为自由球。`;
      return base;
    }

    base.decision = this.decision;
    return base;
  }

  objective(table: TableSnapshot): string {
    void table;
    if (this.isBreakShot) return '开球：母球置于 D 区，击打红球';
    if (this.nominated !== null) return `自由球：击打指定的${ballName(this.nominated)}`;
    if (this.ballOn === 'red') return '击打红球';
    if (this.ballOn === 'colour') return '击打任意一颗彩球（落袋后复位）';
    return `击打${ballName(this.ballOn)}`;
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
