import { describe, expect, it } from 'vitest';
import { Match } from '@/core/game/match';
import type { ShotIntent } from '@/core/physics';
import type { ShotOutcome } from '@/core/rules';

function runShot(match: Match, intent: ShotIntent): ShotOutcome {
  match.shoot(intent);
  let guard = 0;
  while (!match.readyToAdjudicate() && guard++ < 60 * 240) match.update(1 / 60);
  return match.finishShot();
}

function aimAtCorner(match: Match, ballId: number, back = 0.25): number {
  const { halfLength, halfWidth } = match.geometry;
  const pocket = { x: halfLength, y: halfWidth };
  const target = { x: pocket.x - 0.17, y: pocket.y - 0.15 };
  const dx = pocket.x - target.x;
  const dy = pocket.y - target.y;
  const len = Math.hypot(dx, dy);
  match.sim.placeBall(ballId, target.x, target.y);
  match.sim.placeBall(0, target.x - (dx / len) * back, target.y - (dy / len) * back);
  return Math.atan2(dy, dx);
}

describe('三种玩法均可完整结束比赛', () => {
  it('中式八球：清完本方球后打进 8 号球 → 比赛结束并生成结果', () => {
    const match = new Match({ game: 'chinese8', mode: 'versus', players: ['甲', '乙'] });
    match.engine.isBreakShot = false;
    (match.engine as unknown as { groups: [string, string] }).groups = ['solids', 'stripes'];
    for (const b of match.sim.balls) {
      if (b.id !== 0 && b.id !== 8) b.pocketed = true;
    }

    const angle = aimAtCorner(match, 8);
    const outcome = runShot(match, { angle, power: 45, tipX: 0, tipY: -0.2 });

    expect(outcome.fouls).toHaveLength(0);
    expect(outcome.frameOver).toBe(true);
    expect(outcome.winner).toBe(0);
    expect(match.phase).toBe('over');
    const result = match.result()!;
    expect(result.winner).toBe(0);
    expect(result.players).toEqual(['甲', '乙']);
    expect(result.shots[0]).toBe(1);
  });

  it('美式九球：合法打进 9 号球 → 比赛结束', () => {
    const match = new Match({ game: 'nineball', mode: 'versus', players: ['甲', '乙'] });
    match.engine.isBreakShot = false;
    for (const b of match.sim.balls) {
      if (b.id !== 0 && b.id !== 9) b.pocketed = true;
    }

    const angle = aimAtCorner(match, 9);
    const outcome = runShot(match, { angle, power: 45, tipX: 0, tipY: -0.2 });

    expect(outcome.fouls).toHaveLength(0);
    expect(outcome.frameOver).toBe(true);
    expect(outcome.winner).toBe(0);
    expect(match.result()!.winner).toBe(0);
  });

  it('斯诺克：打进最后一颗黑球 → 比赛结束', () => {
    const match = new Match({ game: 'snooker', mode: 'versus', players: ['甲', '乙'] });
    match.engine.isBreakShot = false;
    for (const b of match.sim.balls) {
      if (b.id !== 0 && b.id !== 21) b.pocketed = true;
    }
    (match.engine as unknown as { ballOn: number }).ballOn = 21;

    const angle = aimAtCorner(match, 21);
    const outcome = runShot(match, { angle, power: 45, tipX: 0, tipY: -0.2 });

    expect(outcome.fouls).toHaveLength(0);
    expect(outcome.frameOver).toBe(true);
    expect(outcome.winner).toBe(0);
    expect(match.engine.score[0]).toBe(7);
    expect(match.result()!.score[0]).toBe(7);
  });

  it('自由练习：清台后结束并记录杆数', () => {
    const match = new Match({ game: 'chinese8', mode: 'practice', players: ['练习者', ''] });
    match.engine.isBreakShot = false;
    for (const b of match.sim.balls) {
      if (b.id !== 0 && b.id !== 15) b.pocketed = true;
    }
    const angle = aimAtCorner(match, 15);
    const outcome = runShot(match, { angle, power: 45, tipX: 0, tipY: -0.2 });

    expect(outcome.frameOver).toBe(true);
    const result = match.result()!;
    expect(result.mode).toBe('practice');
    expect(result.shots[0]).toBe(1);
  });
});
