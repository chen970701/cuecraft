import { describe, expect, it } from 'vitest';
import { Match } from '@/core/game/match';
import type { ShotIntent } from '@/core/physics';
import type { ShotOutcome } from '@/core/rules';

function runShot(match: Match, intent: ShotIntent, frameDt = 1 / 60): ShotOutcome {
  match.shoot(intent);
  let guard = 0;
  while (!match.readyToAdjudicate() && guard++ < 60 * 240) {
    match.update(frameDt);
  }
  expect(match.readyToAdjudicate()).toBe(true);
  return match.finishShot();
}

/** 把母球放在目标球后方，使目标球正对角袋 */
function setupStraightPot(match: Match, ballId: number, pocket: { x: number; y: number }, back = 0.25) {
  const { halfLength, halfWidth } = match.geometry;
  const target = { x: pocket.x - Math.sign(pocket.x) * 0.17, y: pocket.y - Math.sign(pocket.y) * 0.15 };
  const dx = pocket.x - target.x;
  const dy = pocket.y - target.y;
  const len = Math.hypot(dx, dy);
  const dir = { x: dx / len, y: dy / len };
  match.sim.placeBall(ballId, target.x, target.y);
  match.sim.placeBall(0, target.x - dir.x * back, target.y - dir.y * back);
  void halfLength;
  void halfWidth;
  return Math.atan2(dir.y, dir.x);
}

describe('比赛流程：物理 + 规则端到端', () => {
  it('中式八球：开放球局打进全色球 → 确定花色并继续击球', () => {
    const match = new Match({ game: 'chinese8', mode: 'versus', players: ['甲', '乙'] });
    match.engine.isBreakShot = false;
    const angle = setupStraightPot(match, 1, { x: 1.27, y: 0.635 });

    const outcome = runShot(match, { angle, power: 45, tipX: 0, tipY: -0.2 });

    expect(outcome.fouls).toHaveLength(0);
    expect(match.sim.getBall(1)!.pocketed).toBe(true);
    expect(outcome.nextPlayer).toBe(0);
    const engine = match.engine as unknown as { groups: [string | null, string | null] };
    expect(engine.groups).toEqual(['solids', 'stripes']);
    expect(match.phase).toBe('aiming');
  });

  it('中式八球：母球落袋 → 犯规，对手获得自由球', () => {
    const match = new Match({ game: 'chinese8', mode: 'versus', players: ['甲', '乙'] });
    match.engine.isBreakShot = false;
    // 直接把母球放在角袋口并朝袋口击打
    match.sim.placeBall(0, 1.1, 0.5);
    const angle = Math.atan2(0.635 - 0.5, 1.27 - 1.1);
    const outcome = runShot(match, { angle, power: 30, tipX: 0, tipY: 0 });

    expect(outcome.fouls.map((f) => f.code)).toContain('cue-ball-lost');
    expect(outcome.ballInHand).toBe('anywhere');
    expect(outcome.nextPlayer).toBe(1);
    // 母球已被重新摆回台面，等待玩家摆放
    expect(match.cueBall.pocketed).toBe(false);
  });

  it('中式八球：认输后比赛结束并生成结果', () => {
    const match = new Match({ game: 'chinese8', mode: 'versus', players: ['甲', '乙'] });
    const outcome = match.concede(0);
    expect(outcome.frameOver).toBe(true);
    expect(match.phase).toBe('over');
    const result = match.result();
    expect(result).not.toBeNull();
    expect(result!.winner).toBe(1);
    expect(result!.players).toEqual(['甲', '乙']);
    expect(result!.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('中途退出不会产生比赛结果', () => {
    const match = new Match({ game: 'nineball', mode: 'versus', players: ['甲', '乙'] });
    runShot(match, { angle: 0, power: 60, tipX: 0, tipY: 0 });
    expect(match.phase).not.toBe('over');
    expect(match.result()).toBeNull();
  });

  it('美式九球：犯规时打进 9 号球 → 9 号球复位', () => {
    const match = new Match({ game: 'nineball', mode: 'versus', players: ['甲', '乙'] });
    match.engine.isBreakShot = false;
    const angle = setupStraightPot(match, 9, { x: 1.27, y: 0.635 }, 0.15);

    // 高杆跟进，母球会跟着 9 号球一起掉袋 → 犯规
    const outcome = runShot(match, { angle, power: 55, tipX: 0, tipY: 0.6 });

    expect(outcome.fouls.length).toBeGreaterThan(0);
    expect(outcome.frameOver).toBe(false);
    const nine = match.sim.getBall(9)!;
    expect(nine.pocketed).toBe(false);
    expect(Math.abs(nine.x - match.spec.footSpotX)).toBeLessThan(0.2);
  });

  it('斯诺克：打进红球得 1 分，下一杆活球为彩球', () => {
    const match = new Match({ game: 'snooker', mode: 'versus', players: ['甲', '乙'] });
    match.engine.isBreakShot = false;
    const { halfLength, halfWidth } = match.geometry;
    const angle = setupStraightPot(match, 3, { x: halfLength, y: halfWidth }, 0.25);

    const outcome = runShot(match, { angle, power: 40, tipX: 0, tipY: -0.2 });

    expect(outcome.fouls).toHaveLength(0);
    expect(match.engine.score[0]).toBe(1);
    expect((match.engine as unknown as { ballOn: string }).ballOn).toBe('colour');
    expect(outcome.nextPlayer).toBe(0);
  });

  it('自由练习：不判犯规，母球落袋后重新摆回，全部打进后结束', () => {
    const match = new Match({ game: 'nineball', mode: 'practice', players: ['练习', ''] });
    match.engine.isBreakShot = false;
    match.sim.placeBall(0, 1.1, 0.5);
    const angle = Math.atan2(0.635 - 0.5, 1.27 - 1.1);
    const outcome = runShot(match, { angle, power: 30, tipX: 0, tipY: 0 });

    expect(outcome.fouls).toHaveLength(0);
    expect(match.cueBall.pocketed).toBe(false);
    expect(match.engine.shotCount[0]).toBe(1);

    // 手动清空台面后击球 → 练习结束
    for (const b of match.sim.balls) {
      if (b.id !== 0) b.pocketed = true;
    }
    const end = runShot(match, { angle: 0, power: 10, tipX: 0, tipY: 0 });
    expect(end.frameOver).toBe(true);
    expect(match.phase).toBe('over');
    expect(match.result()!.shots[0]).toBe(2);
  });

  it('物理事件会通过 update 传递给音效系统', () => {
    const match = new Match({ game: 'chinese8', mode: 'versus', players: ['甲', '乙'] });
    match.shoot({ angle: 0, power: 100, tipX: 0, tipY: 0.2 });
    const events = [];
    let guard = 0;
    while (!match.readyToAdjudicate() && guard++ < 60 * 240) {
      events.push(...match.update(1 / 60));
    }
    expect(events.some((e) => e.kind === 'ball-ball')).toBe(true);
    expect(events.some((e) => e.kind === 'ball-cushion')).toBe(true);
  });
});
