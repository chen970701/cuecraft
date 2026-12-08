import { describe, expect, it } from 'vitest';
import { makeSim, setVelocity } from '../helpers';

describe('物理验证：滑动、滚动与停止', () => {
  const R = 0.05715 / 2;

  it('中杆击球：滑动转滚动后速度为初速的 5/7', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: -1.0, y: 0 }]);
    const b = sim.getBall(0)!;
    const v0 = 3;
    setVelocity(b, v0, 0);

    const p = sim.params;
    const expectedT = (2 * v0) / (7 * p.muSlide * p.gravity);

    let guard = 0;
    while (b.state === 'sliding' && guard++ < 100000) sim.step();

    expect(b.state).toBe('rolling');
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo((5 / 7) * v0, 3);
    expect(sim.time).toBeGreaterThan(expectedT * 0.95);
    expect(sim.time).toBeLessThan(expectedT * 1.1);
  });

  it('滑动阶段运动方向不发生偏转', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: -1.0, y: 0.1 }]);
    const b = sim.getBall(0)!;
    setVelocity(b, 2, 0.5);
    for (let i = 0; i < 60; i++) sim.step();
    expect(b.y - 0.1).toBeCloseTo(0.5 * (b.x + 1.0) / 2, 6);
  });

  it('纯后旋球会被摩擦力向后推', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: 0, y: 0 }]);
    const b = sim.getBall(0)!;
    b.vx = 0;
    b.vy = 0;
    b.wy = -40; // 相对 +x 方向的后旋
    b.wx = 0;
    b.wz = 0;
    b.state = 'sliding';
    for (let i = 0; i < 120; i++) sim.step();
    expect(b.vx).toBeLessThan(0);
    expect(b.x).toBeLessThan(0);
  });

  it('滚动停止距离符合 v² / (2·μr·g)', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: -1.0, y: 0 }]);
    const b = sim.getBall(0)!;
    const v0 = 0.5;
    b.vx = v0;
    b.vy = 0;
    b.wx = 0;
    b.wy = v0 / R;
    b.state = 'rolling';

    sim.runToRest();

    const p = sim.params;
    const expected = (v0 * v0) / (2 * p.muRoll * p.gravity);
    expect(b.state).toBe('rest');
    expect(b.x + 1.0).toBeCloseTo(expected, 2);
  });

  it('低速滚动最终完全静止', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: 0, y: 0 }]);
    const b = sim.getBall(0)!;
    b.vx = 0.05;
    b.vy = 0;
    b.wy = 0.05 / R;
    b.state = 'rolling';
    const t = sim.runToRest();
    expect(b.state).toBe('rest');
    expect(b.vx).toBe(0);
    expect(b.wy).toBe(0);
    expect(t).toBeLessThan(2);
  });

  it('原地自旋按固定速率衰减至静止', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: 0, y: 0 }]);
    const b = sim.getBall(0)!;
    b.wz = 20;
    b.state = 'spinning';
    const t = sim.runToRest();
    expect(b.state).toBe('rest');
    expect(b.wz).toBe(0);
    expect(t).toBeCloseTo(20 / sim.params.spinDecay, 1);
  });

  it('所有球静止后才算一杆结束', () => {
    const sim = makeSim('chinese8', [
      { id: 0, x: -0.5, y: 0 },
      { id: 1, x: 0.5, y: 0 },
    ]);
    setVelocity(sim.getBall(0)!, 1.5, 0);
    expect(sim.isAtRest()).toBe(false);
    sim.runToRest();
    expect(sim.isAtRest()).toBe(true);
  });
});
