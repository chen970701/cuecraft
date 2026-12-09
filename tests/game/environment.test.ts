import { describe, expect, it } from 'vitest';
import { ENVIRONMENT_IDS, isEnvironmentId } from '@/render/environments/themes';
import { liveRefs, useApp } from '@/state/store';

/** Node 环境下没有 localStorage：用一个内存实现代替 */
const storage = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, v),
  removeItem: (k: string) => void storage.delete(k),
  clear: () => storage.clear(),
};

/**
 * 环境切换不得影响物理：环境只是渲染状态。
 * 这里用真实的 store + 比赛控制器跑同一杆，
 * 一组在推进过程中反复切换环境，一组完全不切换，最终物理状态必须逐位一致。
 */

const CONFIG = {
  game: 'chinese8' as const,
  mode: 'practice' as const,
  players: ['练习者', ''] as [string, string],
};

function snapshotBalls(): string {
  const match = useApp.getState().match!;
  return JSON.stringify(
    match.sim.balls.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      wx: b.wx,
      wy: b.wy,
      wz: b.wz,
      state: b.state,
      pocketed: b.pocketed,
      out: b.out,
    })),
  );
}

/** 打一杆开球并推进到球停，返回最终状态 */
function playBreakShot(switchEnvironment: boolean): { balls: string; message: string; shots: number } {
  const store = useApp.getState();
  store.startMatch({ ...CONFIG });
  const match = useApp.getState().match!;

  liveRefs.aimAngle = 0.05;
  useApp.getState().setPower(92);
  useApp.getState().setTip(0.15, -0.25);
  useApp.getState().requestShot();

  let guard = 0;
  while (guard++ < 60 * 300) {
    useApp.getState().tick(1 / 60);
    if (switchEnvironment && guard % 5 === 0) {
      const id = ENVIRONMENT_IDS[(guard / 5) % ENVIRONMENT_IDS.length];
      useApp.getState().setEnvironment(id);
    }
    if (!liveRefs.strike && match.phase !== 'simulating') break;
  }

  return {
    balls: snapshotBalls(),
    message: useApp.getState().message,
    shots: match.engine.shotCount[0],
  };
}

describe('环境切换与物理一致性', () => {
  it('切换环境不改变任何物理状态（逐位一致）', () => {
    const without = playBreakShot(false);
    const withSwitch = playBreakShot(true);

    expect(withSwitch.balls).toBe(without.balls);
    expect(withSwitch.message).toBe(without.message);
    expect(withSwitch.shots).toBe(without.shots);
    expect(withSwitch.shots).toBeGreaterThan(0);
  });

  it('切换环境不会重建比赛，物理引擎实例保持不变', () => {
    useApp.getState().startMatch({ ...CONFIG });
    const before = useApp.getState().match!;
    const simBefore = before.sim;

    for (const id of ENVIRONMENT_IDS) useApp.getState().setEnvironment(id);

    const after = useApp.getState().match!;
    expect(after).toBe(before);
    expect(after.sim).toBe(simBefore);
    expect(useApp.getState().environment).toBe(ENVIRONMENT_IDS[ENVIRONMENT_IDS.length - 1]);
  });

  it('环境选择会被持久化，非法值不会通过校验', () => {
    useApp.getState().setEnvironment('club');
    const raw = storage.get('real-billiards-3d-settings');
    expect(raw).toBeDefined();
    expect(JSON.parse(raw!).environment).toBe('club');
    useApp.getState().setEnvironment('modern');

    expect(isEnvironmentId('modern')).toBe(true);
    expect(isEnvironmentId('club')).toBe(true);
    expect(isEnvironmentId('venue')).toBe(true);
    expect(isEnvironmentId('basement')).toBe(false);
    expect(isEnvironmentId(undefined)).toBe(false);
  });
});
