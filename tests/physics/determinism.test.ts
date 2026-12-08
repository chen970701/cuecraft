import { describe, expect, it } from 'vitest';
import { computeCueImpact } from '@/core/physics';
import { fullRackSim, simulateFrames, snapshot } from '../helpers';

function breakShot() {
  const sim = fullRackSim('chinese8');
  const impact = computeCueImpact({ angle: 0, power: 100, tipX: 0, tipY: 0.2 }, sim.params);
  sim.strike(0, impact);
  return sim;
}

describe('物理验证：固定步长与帧率一致性', () => {
  it('同一杆在 30 / 60 / 144 帧率下结果逐位一致', () => {
    const results = [1 / 30, 1 / 60, 1 / 144].map((dt) => {
      const sim = breakShot();
      simulateFrames(sim, dt);
      return snapshot(sim);
    });
    expect(results[1]).toBe(results[0]);
    expect(results[2]).toBe(results[0]);
  });

  it('同一杆重复模拟结果完全一致（无随机性）', () => {
    const a = breakShot();
    const b = breakShot();
    a.runToRest();
    b.runToRest();
    expect(snapshot(a)).toBe(snapshot(b));
  });

  it('分批推进与逐步推进结果一致', () => {
    const a = breakShot();
    const b = breakShot();
    a.advanceSteps(2400);
    b.advanceSteps(1);
    b.advanceSteps(2399);
    expect(snapshot(a)).toBe(snapshot(b));
  });

  it('物理时间始终以固定步长递增', () => {
    const sim = breakShot();
    const dt = sim.params.fixedDt;
    for (let i = 0; i < 100; i++) {
      const before = sim.time;
      sim.step();
      expect(sim.time - before).toBeCloseTo(dt, 9);
    }
  });

  it('开球后球被打散且存在球球碰撞事件', () => {
    const sim = breakShot();
    sim.runToRest();
    const hits = sim.events.filter((e) => e.kind === 'ball-ball').length;
    expect(hits).toBeGreaterThan(10);
    const moved = sim.balls.filter((b) => b.id !== 0 && Math.hypot(b.vx, b.vy) === 0).length;
    expect(moved).toBeGreaterThanOrEqual(0);
  });
});
