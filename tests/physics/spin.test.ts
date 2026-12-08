import { describe, expect, it } from 'vitest';
import { computeCueImpact } from '@/core/physics';
import { makeSim } from '../helpers';

describe('物理验证：旋转与杆法', () => {
  const R = 0.05715 / 2;

  /**
   * 母球在 (0,0)，目标球在 (0,0.4)，沿 +y 方向正面相撞。
   * 目标球随后直接落入上方中袋，母球留在台面上，便于观察杆法效果。
   */
  function shotWithTip(tipY: number, power = 70) {
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0, y: 0.4 },
    ]);
    const impact = computeCueImpact({ angle: Math.PI / 2, power, tipX: 0, tipY }, sim.params);
    sim.strike(0, impact);
    while (!sim.events.some((e) => e.kind === 'ball-ball')) sim.step();
    const contactY = sim.getBall(0)!.y;
    const contactTime = sim.time;
    // 再推进 0.3 s，观察旋转转化为线速度后的方向
    while (sim.time < contactTime + 0.3) sim.step();
    const cue = sim.getBall(0)!;
    return { sim, cue, contactY, vy: cue.vy, impact };
  }

  it('击球模型：击球点 +0.4R 时立即得到纯滚动', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: 0, y: 0 }]);
    const impact = computeCueImpact({ angle: 0, power: 50, tipX: 0, tipY: 0.4 }, sim.params);
    const speed = Math.hypot(impact.vx, impact.vy);
    // 纯滚动要求 ω = v / R（滚动方向沿 +x 时 ω 沿 +y）
    expect(Math.hypot(impact.wx, impact.wy)).toBeCloseTo(speed / R, 6);
    expect(impact.wz).toBeCloseTo(0, 12);
  });

  it('击球模型：击球点越偏离中心，球速越小', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: 0, y: 0 }]);
    const center = computeCueImpact({ angle: 0, power: 50, tipX: 0, tipY: 0 }, sim.params);
    const off = computeCueImpact({ angle: 0, power: 50, tipX: 0, tipY: 0.6 }, sim.params);
    expect(Math.hypot(off.vx, off.vy)).toBeLessThan(Math.hypot(center.vx, center.vy));
  });

  it('击球模型：超出有效范围判定为滑杆', () => {
    const sim = makeSim('chinese8', [{ id: 0, x: 0, y: 0 }]);
    const bad = computeCueImpact({ angle: 0, power: 50, tipX: 0.6, tipY: 0.6 }, sim.params);
    expect(bad.miscue).toBe(true);
    const ok = computeCueImpact({ angle: 0, power: 50, tipX: 0.4, tipY: 0.4 }, sim.params);
    expect(ok.miscue).toBe(false);
  });

  it('高杆跟进、低杆缩杆、中杆居中：三者速度方向依次为正、负、中间', () => {
    const follow = shotWithTip(0.5);
    const center = shotWithTip(0);
    const draw = shotWithTip(-0.5);

    expect(follow.vy).toBeGreaterThan(0.2);
    expect(draw.vy).toBeLessThan(-0.2);
    expect(center.vy).toBeLessThan(follow.vy);
    expect(center.vy).toBeGreaterThan(draw.vy);
    // 目标球应已落入中袋，母球仍在台面上
    expect(follow.sim.getBall(1)!.pocketed).toBe(true);
    expect(follow.cue.pocketed).toBe(false);
  });

  it('低杆：母球最终停在碰撞点之后（缩杆）', () => {
    const { sim, cue, contactY } = shotWithTip(-0.6, 85);
    sim.runToRest();
    expect(cue.y).toBeLessThan(contactY);
  });

  it('右塞与左塞：相同速度下，右塞使球沿库边方向的分速度增大（跑塞），左塞反之', () => {
    function bounce(wz: number) {
      const sim = makeSim('chinese8', [{ id: 0, x: 0.5, y: 0 }]);
      const cue = sim.getBall(0)!;
      // 固定相同的线速度，只改变侧旋
      cue.vx = 1.5;
      cue.vy = 1.5;
      cue.wz = wz;
      cue.state = 'sliding';
      while (!sim.events.some((e) => e.kind === 'ball-cushion')) sim.step();
      return { vx: cue.vx, vy: cue.vy, wz: cue.wz };
    }

    const none = bounce(0);
    const right = bounce(100);
    const left = bounce(-100);

    // 右塞（俯视逆时针）撞上长库时是跑塞：沿库边方向的分速度增大
    expect(right.vx).toBeGreaterThan(none.vx + 0.1);
    expect(none.vx).toBeGreaterThan(left.vx - 0.05);
    expect(right.vx).toBeGreaterThan(left.vx + 0.2);
    // 反弹后残余侧旋方向相反
    expect(right.wz).toBeGreaterThan(0);
    expect(left.wz).toBeLessThan(0);
  });

  it('侧旋会传递给目标球（旋转传递）', () => {
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0.4, y: 2 * R * Math.sin(Math.PI / 6) },
    ]);
    const impact = computeCueImpact({ angle: 0, power: 40, tipX: 0.5, tipY: 0 }, sim.params);
    sim.strike(0, impact);
    while (!sim.events.some((e) => e.kind === 'ball-ball')) sim.step();
    expect(Math.abs(sim.getBall(1)!.wz)).toBeGreaterThan(1);
  });

  it('加塞击球会产生投掷效应，目标球偏离连心线', () => {
    const sim = makeSim('chinese8', [
      { id: 0, x: 0, y: 0 },
      { id: 1, x: 0.4, y: 2 * R * Math.sin(Math.PI / 6) },
    ]);
    const impact = computeCueImpact({ angle: 0, power: 40, tipX: 0.5, tipY: 0 }, sim.params);
    sim.strike(0, impact);
    while (!sim.events.some((e) => e.kind === 'ball-ball')) sim.step();
    const cue = sim.getBall(0)!;
    const obj = sim.getBall(1)!;
    const nx = obj.x - cue.x;
    const ny = obj.y - cue.y;
    const angle = Math.acos(
      (nx * obj.vx + ny * obj.vy) / (Math.hypot(nx, ny) * Math.hypot(obj.vx, obj.vy)),
    );
    expect(angle).toBeGreaterThan(0.002);
    expect(angle).toBeLessThan(0.2);
  });
});
