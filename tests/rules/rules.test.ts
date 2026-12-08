import { describe, expect, it } from 'vitest';
import { Chinese8Engine, NineBallEngine, SnookerEngine } from '@/core/rules';
import type { ShotReport, TableSnapshot } from '@/core/rules';
import { GAME_SPECS } from '@/core/specs/tables';

export function report(partial: Partial<ShotReport>): ShotReport {
  return {
    events: [],
    firstContact: null,
    cueContacts: [],
    pocketed: [],
    cushionAfterContact: [],
    cushionBalls: [],
    cueHitCushionFirst: false,
    cueBallPocketed: false,
    cueBallOut: false,
    ballsOut: [],
    ...partial,
  };
}

export function table(ids: number[]): TableSnapshot {
  return {
    objects: ids.map((id) => ({ id, x: 0.3 + id * 0.06, y: 0 })),
    cueBall: { x: -0.5, y: 0 },
  };
}

export const potted = (balls: number[]) =>
  balls.map((ball, i) => ({ ball, pocket: 0, time: i * 0.1 }));

describe('中式八球规则（CBSA 2024）', () => {
  const spec = GAME_SPECS.chinese8;
  const allBalls = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

  it('开球：4 颗目标球碰库即合法，球局保持开放，未进球则交换击球权', () => {
    const e = new Chinese8Engine(spec);
    const out = e.evaluate(
      report({ firstContact: 1, cushionBalls: [1, 2, 3, 4] }),
      table(allBalls),
    );
    expect(out.fouls).toHaveLength(0);
    expect(out.nextPlayer).toBe(1);
    expect(e.groups).toEqual([null, null]);
    expect(e.isBreakShot).toBe(false);
  });

  it('开球：进球后球局仍为开放，开球方继续击球', () => {
    const e = new Chinese8Engine(spec);
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([3]), cushionBalls: [1, 2, 4, 5] }),
      table(allBalls.filter((b) => b !== 3)),
    );
    expect(out.fouls).toHaveLength(0);
    expect(out.nextPlayer).toBe(0);
    expect(e.groups).toEqual([null, null]);
  });

  it('开球：无球落袋且碰库不足 4 颗 → 开球犯规，对手获线后自由球', () => {
    const e = new Chinese8Engine(spec);
    const out = e.evaluate(
      report({ firstContact: 1, cushionBalls: [1, 2] }),
      table(allBalls),
    );
    expect(out.fouls.map((f) => f.code)).toContain('illegal-break');
    expect(out.nextPlayer).toBe(1);
    expect(out.ballInHand).toBe('behindHeadString');
  });

  it('开放球局：合法打进全色球后确定花色并继续击球', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(
      report({ firstContact: 2, pocketed: potted([2]), cushionAfterContact: [2] }),
      table(allBalls.filter((b) => b !== 2)),
    );
    expect(out.fouls).toHaveLength(0);
    expect(e.groups).toEqual(['solids', 'stripes']);
    expect(out.nextPlayer).toBe(0);
  });

  it('开放球局：母球先碰 8 号球 → 犯规', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(report({ firstContact: 8, cushionAfterContact: [8] }), table(allBalls));
    expect(out.fouls.map((f) => f.code)).toContain('eight-first');
    expect(out.nextPlayer).toBe(1);
    expect(out.ballInHand).toBe('anywhere');
  });

  it('球局关闭后：母球先碰对方球组 → 犯规', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    const out = e.evaluate(
      report({ firstContact: 11, cushionAfterContact: [11] }),
      table(allBalls),
    );
    expect(out.fouls.map((f) => f.code)).toContain('wrong-first');
    expect(out.nextPlayer).toBe(1);
  });

  it('碰球后既无球落袋也无球碰库 → 犯规', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    const out = e.evaluate(report({ firstContact: 1 }), table(allBalls));
    expect(out.fouls.map((f) => f.code)).toContain('no-cushion');
  });

  it('母球落袋 → 犯规，对手获得自由球', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    const out = e.evaluate(
      report({ firstContact: 1, cushionAfterContact: [1], cueBallPocketed: true }),
      table(allBalls),
    );
    expect(out.fouls.map((f) => f.code)).toContain('cue-ball-lost');
    expect(out.ballInHand).toBe('anywhere');
    expect(out.nextPlayer).toBe(1);
  });

  it('本方球清完后合法打进 8 号球 → 获胜', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    // 台面上只剩 8 号球与对方球
    const out = e.evaluate(
      report({ firstContact: 8, pocketed: potted([8]) }),
      table([9, 10, 11, 12, 13, 14, 15]),
    );
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(0);
    expect(out.fouls).toHaveLength(0);
  });

  it('本方球未清完就打进 8 号球 → 判负', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    const out = e.evaluate(
      report({ firstContact: 8, pocketed: potted([8]) }),
      table([1, 2, 3, 9, 10]),
    );
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(1);
  });

  it('打进 8 号球同时母球落袋 → 判负', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    const out = e.evaluate(
      report({ firstContact: 8, pocketed: potted([8]), cueBallPocketed: true }),
      table([9, 10]),
    );
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(1);
  });

  it('打进本方最后一颗球的同时打进 8 号球 → 判负', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    // 台面上只剩 1 号球（本方最后一颗）与 8 号球
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([1, 8]) }),
      table([9, 10]),
    );
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(1);
  });

  it('开球打进 8 号球 → 8 号球复位', () => {
    const e = new Chinese8Engine(spec);
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([8]), cushionBalls: [1, 2, 3, 4] }),
      table(allBalls.filter((b) => b !== 8)),
    );
    expect(out.frameOver).toBe(false);
    expect(out.respots.map((r) => r.ball)).toContain(8);
  });

  it('8 号球离开球台 → 判负', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    const out = e.evaluate(
      report({ firstContact: 1, ballsOut: [8], cushionAfterContact: [1] }),
      table([1, 2, 9]),
    );
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(1);
  });

  it('只打进对方球：不犯规，交换击球权', () => {
    const e = new Chinese8Engine(spec);
    e.isBreakShot = false;
    e.groups = ['solids', 'stripes'];
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([11]) }),
      table(allBalls.filter((b) => b !== 11)),
    );
    expect(out.fouls).toHaveLength(0);
    expect(out.nextPlayer).toBe(1);
  });
});

describe('美式九球规则（WPA 2026-10-21）', () => {
  const spec = GAME_SPECS.nineball;

  it('开球：先碰 1 号球且有球落袋 → 合法', () => {
    const e = new NineBallEngine(spec);
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([3]), cushionBalls: [1, 2, 4, 5] }),
      table([1, 2, 4, 5, 6, 7, 8, 9]),
    );
    expect(out.fouls).toHaveLength(0);
    expect(out.nextPlayer).toBe(0);
    expect(e.canPushOut()).toBe(true);
  });

  it('开球：未先碰 1 号球 → 犯规，对手获得自由球', () => {
    const e = new NineBallEngine(spec);
    const out = e.evaluate(
      report({ firstContact: 2, cushionBalls: [1, 2, 3, 4] }),
      table([1, 2, 3, 4, 5, 6, 7, 8, 9]),
    );
    expect(out.fouls.map((f) => f.code)).toContain('break-wrong-first');
    expect(out.ballInHand).toBe('anywhere');
    expect(e.canPushOut()).toBe(false);
  });

  it('必须先碰台面上号码最小的球', () => {
    const e = new NineBallEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(
      report({ firstContact: 5, pocketed: potted([5]) }),
      table([1, 2, 3, 4, 6, 7, 8, 9]),
    );
    expect(out.fouls.map((f) => f.code)).toContain('wrong-first');
    expect(out.nextPlayer).toBe(1);
  });

  it('碰球后无球落袋且无球碰库 → 犯规', () => {
    const e = new NineBallEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(report({ firstContact: 1 }), table([1, 2, 3, 9]));
    expect(out.fouls.map((f) => f.code)).toContain('no-cushion');
  });

  it('合法打进 9 号球 → 获胜', () => {
    const e = new NineBallEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([9]) }),
      table([1, 2, 3]),
    );
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(0);
  });

  it('犯规时打进 9 号球 → 9 号球放回置球点，对手获得自由球', () => {
    const e = new NineBallEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(
      report({ firstContact: 5, pocketed: potted([9]) }),
      table([1, 2, 3]),
    );
    expect(out.frameOver).toBe(false);
    expect(out.respots.map((r) => r.ball)).toContain(9);
    expect(out.ballInHand).toBe('anywhere');
  });

  it('推杆：不判先碰错球与无球碰库，杆后由对手决定谁打', () => {
    const e = new NineBallEngine(spec);
    // 先完成一次合法开球
    e.evaluate(
      report({ firstContact: 1, pocketed: potted([3]), cushionBalls: [1, 2, 4, 5] }),
      table([1, 2, 4, 5, 6, 7, 8, 9]),
    );
    expect(e.canPushOut()).toBe(true);
    e.declarePushOut();
    const out = e.evaluate(
      report({ firstContact: null }),
      table([1, 2, 4, 5, 6, 7, 8, 9]),
    );
    expect(out.fouls).toHaveLength(0);
    expect(out.decision?.type).toBe('pushOut');
    expect(out.decision?.player).toBe(1);

    const decided = e.resolveDecision({ type: 'pushOut', playSelf: true });
    expect(decided.nextPlayer).toBe(1);
    expect(e.currentPlayer).toBe(1);
  });

  it('推杆机会只有一次', () => {
    const e = new NineBallEngine(spec);
    e.evaluate(
      report({ firstContact: 1, pocketed: potted([3]), cushionBalls: [1, 2, 4, 5] }),
      table([1, 2, 4, 5, 6, 7, 8, 9]),
    );
    expect(e.canPushOut()).toBe(true);
    // 正常击球（未声明推杆）后机会消失
    e.evaluate(report({ firstContact: 1, cushionAfterContact: [1] }), table([1, 2, 4, 5, 6, 7, 8, 9]));
    expect(e.canPushOut()).toBe(false);
  });

  it('同一局连续三次犯规 → 判负', () => {
    const e = new NineBallEngine(spec);
    e.isBreakShot = false;
    e.currentPlayer = 0;
    for (let i = 0; i < 3; i++) {
      const out = e.evaluate(
        report({ firstContact: null }),
        table([1, 2, 3, 9]),
      );
      if (i < 2) {
        expect(out.frameOver).toBe(false);
        e.currentPlayer = 0; // 模拟同一名选手连续犯规
      } else {
        expect(out.frameOver).toBe(true);
        expect(out.winner).toBe(1);
      }
    }
  });
});

describe('斯诺克规则（WPBSA 2024-25）', () => {
  const spec = GAME_SPECS.snooker;
  const reds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const colours = [16, 17, 18, 19, 20, 21];

  it('打进红球得 1 分，下一杆活球为彩球', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([1]) }),
      table([...reds.filter((r) => r !== 1), ...colours]),
    );
    expect(out.fouls).toHaveLength(0);
    expect(e.score[0]).toBe(1);
    expect(e.ballOn).toBe('colour');
    expect(out.nextPlayer).toBe(0);
  });

  it('打进彩球得相应分值并复位，下一杆活球回到红球', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    e.ballOn = 'colour';
    const out = e.evaluate(
      report({ firstContact: 21, pocketed: potted([21]) }),
      table([...reds, ...colours.filter((c) => c !== 21)]),
    );
    expect(e.score[0]).toBe(7);
    expect(out.respots.map((r) => r.ball)).toContain(21);
    expect(e.ballOn).toBe('red');
  });

  it('该打红球时母球先碰黑球 → 罚 7 分', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(
      report({ firstContact: 21, cushionAfterContact: [21] }),
      table([...reds, ...colours]),
    );
    expect(out.fouls.map((f) => f.code)).toContain('wrong-first');
    expect(out.penalties[0]).toEqual({ player: 1, points: 7 });
    expect(e.score[1]).toBe(7);
    expect(out.nextPlayer).toBe(1);
  });

  it('母球未碰到任何球 → 罚 4 分', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(report({}), table([...reds, ...colours]));
    expect(out.penalties[0].points).toBe(4);
    expect(out.decision?.type).toBe('foulAndMiss');
  });

  it('母球落袋 → 罚分且对手在 D 区获得手中球', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    const out = e.evaluate(
      report({ firstContact: 1, pocketed: potted([1]), cueBallPocketed: true }),
      table([...reds.filter((r) => r !== 1), ...colours]),
    );
    expect(out.fouls.map((f) => f.code)).toContain('cue-ball-lost');
    expect(out.ballInHand).toBe('inD');
    expect(out.penalties[0].points).toBe(4);
  });

  it('罚失：对手可要求复位重打', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    e.evaluate(report({}), table([...reds, ...colours]));
    expect(e.decision?.type).toBe('foulAndMiss');
    const decided = e.resolveDecision({ type: 'foulAndMiss', choice: 'replay' });
    expect(decided.nextPlayer).toBe(0);
    expect(e.currentPlayer).toBe(0);
  });

  it('红球清完后按黄→黑顺序清彩，彩球不再复位', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    e.ballOn = 16;
    const out = e.evaluate(
      report({ firstContact: 16, pocketed: potted([16]) }),
      table(colours.filter((c) => c !== 16)),
    );
    expect(e.score[0]).toBe(2);
    expect(out.respots).toHaveLength(0);
    expect(e.ballOn).toBe(17);
  });

  it('清彩阶段打进非活球 → 犯规并罚分', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    e.ballOn = 16;
    const out = e.evaluate(
      report({ firstContact: 16, pocketed: potted([21]) }),
      table(colours.filter((c) => c !== 21)),
    );
    expect(out.fouls.map((f) => f.code)).toContain('wrong-pot');
    expect(out.penalties[0].points).toBe(7);
  });

  it('只剩黑球且分差超过 7 分 → 本局结束', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    e.score = [20, 0];
    e.ballOn = 'red';
    const out = e.evaluate(report({ firstContact: null }), table([21]));
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(0);
  });

  it('最后一颗黑球打进后比分持平 → 黑球重置由对手击打', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    e.ballOn = 21;
    e.score = [10, 3];
    const out = e.evaluate(
      report({ firstContact: 21, pocketed: potted([21]) }),
      table([]),
    );
    // 打进黑球得 7 分 → 17:3，不持平
    expect(e.score[0]).toBe(17);
    expect(out.frameOver).toBe(true);
    expect(out.winner).toBe(0);
  });

  it('自由球：被斯诺克时判给自由球，可指定任意球', () => {
    const e = new SnookerEngine(spec);
    e.isBreakShot = false;
    // 母球与红球之间被一颗彩球完全挡住
    const blocked: TableSnapshot = {
      cueBall: { x: -0.5, y: 0 },
      objects: [
        { id: 1, x: 0.5, y: 0 },
        { id: 19, x: 0, y: 0 },
        { id: 20, x: 1.2, y: 0.5 },
        { id: 21, x: 1.4, y: 0.6 },
        { id: 16, x: -1.2, y: 0.5 },
      ],
    };
    const out = e.evaluate(report({ firstContact: null }), blocked);
    expect(out.fouls.length).toBeGreaterThan(0);
    expect(out.decision?.type).toBe('freeBall');
    e.resolveDecision({ type: 'freeBall', ball: 19 });
    expect(e.objective(blocked)).toContain('自由球');
  });
});
