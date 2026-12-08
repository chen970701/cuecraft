import { describe, expect, it } from 'vitest';
import { FRICTIONLESS, kineticEnergy, makeSim, setVelocity } from '../helpers';

describe('物理验证：球球碰撞', () => {
  it('正面碰撞：动量守恒，恢复系数与理论一致', () => {
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0.3, y: 0 },
    ], FRICTIONLESS);
    const cue = sim.getBall(0)!;
    const obj = sim.getBall(1)!;
    setVelocity(cue, 2, 0);

    while (!sim.events.some((e) => e.kind === 'ball-ball')) sim.step();

    const m = sim.params.ballMass;
    const e = sim.params.restitutionBall;
    const before = 2 * m; // 碰撞前总动量 m·2
    const after = m * (cue.vx + obj.vx);
    expect(after).toBeCloseTo(before, 9);

    // 等质量正面碰撞：v1' = v1(1−e)/2，v2' = v1(1+e)/2
    expect(obj.vx).toBeCloseTo((2 * (1 + e)) / 2, 6);
    expect(cue.vx).toBeCloseTo((2 * (1 - e)) / 2, 6);
    // 目标球几乎带走全部速度
    expect(obj.vx).toBeGreaterThan(cue.vx * 10);
  });

  it('正面碰撞：动能只减不增', () => {
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0.3, y: 0 },
    ], FRICTIONLESS);
    const cue = sim.getBall(0)!;
    setVelocity(cue, 3, 0);
    const e0 = kineticEnergy(sim);
    while (!sim.events.some((ev) => ev.kind === 'ball-ball')) sim.step();
    expect(kineticEnergy(sim)).toBeLessThanOrEqual(e0 + 1e-12);
  });

  it('偏心碰撞：目标球沿连心线方向运动（无摩擦时严格成立）', () => {
    const R = 0.05715 / 2;
    // 目标球放在母球正前方偏上，形成约 30° 的切球
    const offsetY = 2 * R * Math.sin(Math.PI / 6);
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0.4, y: offsetY },
    ], { ...FRICTIONLESS, frictionBall: 0 });
    const cue = sim.getBall(0)!;
    const obj = sim.getBall(1)!;
    setVelocity(cue, 2, 0);
    while (!sim.events.some((e) => e.kind === 'ball-ball')) sim.step();

    // 碰撞瞬间的连心线方向可由几何解析得到：接触时两球心距为 2R
    const contactDx = Math.sqrt(4 * R * R - offsetY * offsetY);
    const nLen = Math.hypot(contactDx, offsetY);
    const nx = contactDx / nLen;
    const ny = offsetY / nLen;

    const vLen = Math.hypot(obj.vx, obj.vy);
    const cos = (nx * obj.vx + ny * obj.vy) / vLen;
    expect(cos).toBeCloseTo(1, 6);

    // 母球：切向分量不变，法向分量变为原来的 (1−e)/2
    const e = sim.params.restitutionBall;
    const vnBefore = 2 * nx;
    const tx = -ny;
    const ty = nx;
    const vtBefore = 2 * tx;
    const vnAfter = (vnBefore * (1 - e)) / 2;
    expect(cue.vx * nx + cue.vy * ny).toBeCloseTo(vnAfter, 6);
    expect(cue.vx * tx + cue.vy * ty).toBeCloseTo(vtBefore, 6);
  });

  it('偏心碰撞：带摩擦时出现投掷效应，目标球偏离连心线', () => {
    const R = 0.05715 / 2;
    const offsetY = 2 * R * Math.sin(Math.PI / 6);
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0.4, y: offsetY },
    ], { ...FRICTIONLESS, frictionBall: 0.08 });
    const cue = sim.getBall(0)!;
    const obj = sim.getBall(1)!;
    setVelocity(cue, 2, 0, 0, 0, 30); // 母球带侧旋
    while (!sim.events.some((e) => e.kind === 'ball-ball')) sim.step();

    const nx = obj.x - cue.x;
    const ny = obj.y - cue.y;
    const nLen = Math.hypot(nx, ny);
    const vLen = Math.hypot(obj.vx, obj.vy);
    const angle = Math.acos((nx * obj.vx + ny * obj.vy) / (nLen * vLen));
    expect(angle).toBeGreaterThan(0.002); // 至少约 0.1°
    expect(angle).toBeLessThan(0.2); // 但不会大到失真
  });

  it('多球连续碰撞：动量守恒，末端球获得最大速度', () => {
    const R = 0.05715 / 2;
    const gap = 2 * R + 0.0005;
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0.3, y: 0 },
      { id: 2, x: 0.3 + gap, y: 0 },
      { id: 3, x: 0.3 + 2 * gap, y: 0 },
    ], FRICTIONLESS);
    const cue = sim.getBall(0)!;
    setVelocity(cue, 3, 0);

    const m = sim.params.ballMass;
    // 推进到三次球球碰撞全部发生为止（此时尚未碰到库边）
    let guard = 0;
    while (sim.events.filter((e) => e.kind === 'ball-ball').length < 3 && guard++ < 2000) {
      sim.step();
    }
    expect(sim.events.filter((e) => e.kind === 'ball-ball').length).toBeGreaterThanOrEqual(3);

    const p = sim.balls.reduce((s, b) => s + m * b.vx, 0);
    expect(p).toBeCloseTo(3 * m, 6);

    const last = sim.getBall(3)!;
    const others = sim.balls.filter((b) => b.id !== 3);
    for (const b of others) expect(last.vx).toBeGreaterThanOrEqual(b.vx);
    // 至少发生三次球球碰撞
    expect(sim.events.filter((e) => e.kind === 'ball-ball').length).toBeGreaterThanOrEqual(3);
  });
});
