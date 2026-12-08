import { describe, expect, it } from 'vitest';
import { FRICTIONLESS, makeSim, setVelocity } from '../helpers';

describe('物理验证：库边与球袋', () => {
  const spec = { R: 0.05715 / 2 };

  it('垂直撞库：反弹速度 = 恢复系数 × 入射速度', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: 0.5, y: 0 }], FRICTIONLESS);
    const cue = sim.getBall(0)!;
    const v0 = 3;
    setVelocity(cue, 0, v0);
    while (!sim.events.some((e) => e.kind === 'ball-cushion')) sim.step();
    const e = sim.params.restitutionCushion;
    expect(Math.abs(cue.vy)).toBeCloseTo(v0 * e, 6);
    expect(cue.vy).toBeLessThan(0);
    expect(Math.abs(cue.vx)).toBeLessThan(1e-9);
  });

  it('45° 撞库：入射角等于反射角（无旋转、无库边摩擦）', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: -0.2, y: 0 }], {
      ...FRICTIONLESS,
      frictionCushion: 0,
      cushionContactHeight: 0,
    });
    const cue = sim.getBall(0)!;
    setVelocity(cue, 2, 2);
    while (!sim.events.some((e) => e.kind === 'ball-cushion')) sim.step();
    expect(Math.abs(cue.vy)).toBeCloseTo(2 * sim.params.restitutionCushion, 6);
    expect(cue.vx).toBeCloseTo(2, 6); // 切向速度不变（无摩擦）
  });

  it('连续多库：至少发生三次库边碰撞且每次都满足反射定律', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: -0.5, y: -0.2 }], {
      ...FRICTIONLESS,
      restitutionCushion: 1,
      frictionCushion: 0,
    });
    const cue = sim.getBall(0)!;
    setVelocity(cue, 3, 2.1);

    let bounces = 0;
    for (let i = 0; i < 4000 && bounces < 4; i++) {
      const before = { vx: cue.vx, vy: cue.vy };
      const prevCount = sim.events.filter((e) => e.kind === 'ball-cushion').length;
      sim.step();
      const nowCount = sim.events.filter((e) => e.kind === 'ball-cushion').length;
      if (nowCount > prevCount) {
        bounces++;
        // 速度大小保持不变（e = 1），且只有一个分量变号
        expect(Math.hypot(cue.vx, cue.vy)).toBeCloseTo(Math.hypot(before.vx, before.vy), 6);
        const flipped =
          Math.sign(cue.vx) !== Math.sign(before.vx) || Math.sign(cue.vy) !== Math.sign(before.vy);
        expect(flipped).toBe(true);
      }
    }
    expect(bounces).toBeGreaterThanOrEqual(3);
  });

  it('球袋落球：正对角袋口滚入即落袋', () => {
    const sim = makeSim('chinese8', [{ id: 1, x: 1.0, y: 0.4 }]);
    const b = sim.getBall(1)!;
    // 朝右上角袋方向
    const dx = 1.27 - 1.0;
    const dy = 0.635 - 0.4;
    const len = Math.hypot(dx, dy);
    setVelocity(b, (dx / len) * 2, (dy / len) * 2);
    sim.runToRest();
    expect(b.pocketed).toBe(true);
    expect(sim.events.some((e) => e.kind === 'pocket' && e.ball === 1)).toBe(true);
  });

  it('球袋落球：中袋正对滚入即落袋', () => {
    const sim = makeSim('chinese8', [{ id: 1, x: 0, y: 0.2 }]);
    const b = sim.getBall(1)!;
    setVelocity(b, 0, 2);
    sim.runToRest();
    expect(b.pocketed).toBe(true);
  });

  it('贴着长库滚动经过中袋不会掉落', () => {
    const sim = makeSim('chinese8', [{ id: 1, x: -0.9, y: 0.635 - spec.R }]);
    const b = sim.getBall(1)!;
    setVelocity(b, 1.5, 0);
    // 只推进到越过中袋口为止
    let guard = 0;
    while (b.x < 0.3 && !b.pocketed && guard++ < 5000) sim.step();
    expect(b.pocketed).toBe(false);
    expect(b.x).toBeGreaterThan(0.2);
  });

  it('球不会穿过库边', () => {
    const sim = makeSim('chinese8', [{ id: 1, x: 0, y: 0 }]);
    const b = sim.getBall(1)!;
    setVelocity(b, 8, 0.3);
    sim.runToRest();
    expect(Math.abs(b.x)).toBeLessThanOrEqual(1.27 + 1e-6);
    expect(Math.abs(b.y)).toBeLessThanOrEqual(0.635 + 1e-6);
    expect(b.out).toBe(false);
  });
});
