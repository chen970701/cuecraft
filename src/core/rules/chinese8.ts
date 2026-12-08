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

export type Group = 'solids' | 'stripes';

export function ballGroup(id: number): Group | 'eight' | 'cue' {
  if (id === 0) return 'cue';
  if (id === 8) return 'eight';
  return id <= 7 ? 'solids' : 'stripes';
}

const groupName = (g: Group | null): string =>
  g === 'solids' ? '全色球（1-7 号）' : g === 'stripes' ? '花色球（9-15 号）' : '未确定';

/**
 * 中式八球规则引擎
 * 依据：中国台球协会《中式台球竞赛规则》2024 版
 * 要点：
 *  - 开球须有球落袋或至少 4 颗目标球碰库，否则开球犯规，对手获线后自由球；
 *  - 开球进球后球局仍为开放，击打 8 号球无需指袋；
 *  - 开放球局中合法进球后确定花色，球局关闭；
 *  - 母球必须先碰到本方球组（清完本方球后须先碰 8 号球）；
 *  - 碰球后无球落袋且无球碰库即犯规；
 *  - 犯规后对手获自由球（开球犯规为线后自由球）；
 *  - 本方球未清完即打进 8 号球、打进 8 号球同时犯规、8 号球离开球台 → 判负；
 *  - 跳离台面的目标球不再摆回。
 */
export class Chinese8Engine implements RuleEngine {
  readonly game = 'chinese8' as const;
  currentPlayer = 0;
  ballInHand: BallInHand = 'behindHeadString';
  isBreakShot = true;
  frameOver = false;
  winner: number | null = null;
  score: [number, number] = [0, 0];
  shotCount: [number, number] = [0, 0];
  decision: PendingDecision | null = null;
  groups: [Group | null, Group | null] = [null, null];

  constructor(private readonly spec: GameSpec) {}

  evaluate(report: ShotReport, table: TableSnapshot): ShotOutcome {
    const player = this.currentPlayer;
    const opponent = 1 - player;
    const wasBreak = this.isBreakShot;
    this.shotCount[player] += 1;
    this.isBreakShot = false;

    const potted = report.pocketed.map((p) => p.ball).filter((id) => id !== 0);
    const removed = [...potted, ...report.ballsOut];
    const pottedEight = removed.includes(8);
    const ownGroup = this.groups[player];
    const tableOpen = ownGroup === null;

    // 击球前本方球组是否已清完
    const onTableIds = new Set(table.objects.map((o) => o.id));
    const countGroup = (g: Group): number =>
      table.objects.filter((o) => ballGroup(o.id) === g).length;
    const ownAfter = ownGroup ? countGroup(ownGroup) : 0;
    const ownPottedNow = ownGroup
      ? removed.filter((id) => ballGroup(id) === ownGroup).length
      : 0;
    const ownBefore = ownAfter + ownPottedNow;
    const onEight = !tableOpen && ownBefore === 0;

    const fouls: Foul[] = [];
    if (report.cueBallPocketed || report.cueBallOut) {
      fouls.push({ code: 'cue-ball-lost', reason: '母球落袋或离开球台' });
    }
    if (report.firstContact === null) {
      fouls.push({ code: 'no-contact', reason: '母球没有碰到任何球' });
    } else {
      const firstGroup = ballGroup(report.firstContact);
      if (tableOpen) {
        if (firstGroup === 'eight') {
          fouls.push({ code: 'eight-first', reason: '开放球局时母球不能先碰 8 号球' });
        }
      } else if (onEight) {
        if (firstGroup !== 'eight') {
          fouls.push({ code: 'wrong-first', reason: '本方球已清完，母球必须先碰 8 号球' });
        }
      } else if (firstGroup !== ownGroup) {
        fouls.push({ code: 'wrong-first', reason: `母球必须先碰本方${groupName(ownGroup)}` });
      }
    }
    // 开球另有合法性要求（见下），不适用"碰球后须有球碰库"
    if (
      !wasBreak &&
      report.firstContact !== null &&
      potted.length === 0 &&
      report.cushionAfterContact.length === 0
    ) {
      fouls.push({ code: 'no-cushion', reason: '碰球后没有球落袋，也没有球碰到库边' });
    }
    if (report.ballsOut.length > 0) {
      fouls.push({ code: 'ball-out', reason: '目标球离开球台' });
    }
    if (wasBreak) {
      const objectCushions = report.cushionBalls.filter((id) => id !== 0).length;
      if (potted.length === 0 && objectCushions < 4) {
        fouls.push({
          code: 'illegal-break',
          reason: '开球须有球落袋或至少 4 颗目标球碰库',
        });
      }
    }

    const respots: ShotOutcome['respots'] = [];
    const footSpot = { x: this.spec.footSpotX, y: 0 };
    let frameOver = false;
    let winner: number | null = null;
    let message = '';

    // 8 号球相关判定
    if (pottedEight) {
      if (wasBreak) {
        respots.push({ ball: 8, ...footSpot });
        message = '开球打进 8 号球，8 号球复位至置球点。';
      } else if (!onEight) {
        frameOver = true;
        winner = opponent;
        message = '本方球组尚未清完就打进 8 号球，判负。';
      } else if (fouls.length > 0) {
        frameOver = true;
        winner = opponent;
        message = '打进 8 号球的同时犯规，判负。';
      } else {
        frameOver = true;
        winner = player;
        message = '合法打进 8 号球，获胜！';
      }
    } else if (report.ballsOut.includes(8)) {
      if (wasBreak) {
        respots.push({ ball: 8, ...footSpot });
      } else {
        frameOver = true;
        winner = opponent;
        message = '8 号球离开球台，判负。';
      }
    }

    // 花色确定（开放球局合法进球后）
    if (!frameOver && tableOpen && fouls.length === 0 && !wasBreak) {
      const firstObj = potted.find((id) => ballGroup(id) !== 'eight');
      if (firstObj !== undefined) {
        const g = ballGroup(firstObj) as Group;
        this.groups[player] = g;
        this.groups[opponent] = g === 'solids' ? 'stripes' : 'solids';
        message = `球局关闭：${groupName(g)}。`;
      }
    }

    // 击球权
    let nextPlayer = player;
    if (!frameOver) {
      if (fouls.length > 0) {
        nextPlayer = opponent;
      } else {
        const myGroup = this.groups[player];
        const pottedMine = potted.some((id) =>
          myGroup ? ballGroup(id) === myGroup : ballGroup(id) !== 'eight',
        );
        if (!pottedMine) nextPlayer = opponent;
      }
    }

    // 自由球
    let ballInHand: BallInHand = 'none';
    if (!frameOver && fouls.length > 0) {
      ballInHand = wasBreak ? 'behindHeadString' : 'anywhere';
    } else if (!frameOver && report.cueBallPocketed) {
      ballInHand = 'anywhere';
    }

    // 比分：记录合法打进的目标球数
    if (fouls.length === 0) {
      this.score[player] += potted.filter((id) => ballGroup(id) !== 'eight').length;
    }

    if (fouls.length > 0 && !frameOver) {
      const reasons = fouls.map((f) => f.reason).join('；');
      message = `犯规：${reasons}。${opponent === 0 ? '玩家一' : '玩家二'}获得${
        ballInHand === 'behindHeadString' ? '线后自由球' : '自由球'
      }。`;
    } else if (!frameOver && nextPlayer !== player) {
      message = message || '未打进本方球，交换击球权。';
    } else if (!frameOver && potted.length > 0) {
      message = message || `打进 ${potted.join('、')} 号球，继续击球。`;
    }

    this.currentPlayer = frameOver ? this.currentPlayer : nextPlayer;
    this.ballInHand = ballInHand;
    if (frameOver) {
      this.frameOver = true;
      this.winner = winner;
    }

    // 记录未使用的变量，避免类型检查告警
    void onTableIds;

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
      decision: null,
    };
  }

  resolveDecision(input: DecisionInput): ShotOutcome {
    void input;
    return this.emptyOutcome();
  }

  objective(table: TableSnapshot): string {
    const g = this.groups[this.currentPlayer];
    if (this.isBreakShot) return '开球：母球置于开球线后，须有球落袋或 4 颗目标球碰库';
    if (!g) return '开放球局：可先击打除 8 号球外的任意球';
    const left = table.objects.filter((o) => ballGroup(o.id) === g).length;
    if (left === 0) return '本方球已清完：击打 8 号球';
    return `本方球组：${groupName(g)}，剩余 ${left} 颗`;
  }

  canPushOut(): boolean {
    return false;
  }

  declarePushOut(): void {
    /* 中式八球无推杆规则 */
  }

  nominateFreeBall(): void {
    /* 中式八球无自由球提名 */
  }

  concede(player: number): ShotOutcome {
    this.frameOver = true;
    this.winner = 1 - player;
    return {
      ...this.emptyOutcome(),
      frameOver: true,
      winner: this.winner,
      message: `${player === 0 ? '玩家一' : '玩家二'}认输。`,
    };
  }

  private emptyOutcome(): ShotOutcome {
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
      decision: null,
    };
  }
}
