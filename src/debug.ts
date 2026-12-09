import { perfStats, textureBytes, textureList } from '@/render/environments/perf';
import { liveRefs, useApp } from '@/state/store';

/**
 * 调试钩子：仅在开发模式或地址带 ?debug 时挂载到 window，
 * 供自动化测试读取物理状态与渲染指标（不参与任何业务逻辑）。
 */
export function installDebugHooks(): void {
  if (typeof window === 'undefined') return;
  const enabled = import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');
  if (!enabled) return;

  const api = {
    store: useApp,
    liveRefs,
    perf: () => ({
      ...perfStats,
      textureBytes: textureBytes(),
      textureList: textureList(),
    }),
    /** 当前球局中所有球的物理状态快照（逐位原样，不做任何取整） */
    balls: () => {
      const match = useApp.getState().match;
      if (!match) return null;
      return {
        phase: match.phase,
        currentPlayer: match.currentPlayer,
        shots: [...match.engine.shotCount],
        score: [...match.engine.score],
        balls: match.sim.balls.map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          vx: b.vx,
          vy: b.vy,
          wx: b.wx,
          wy: b.wy,
          wz: b.wz,
          pocketed: b.pocketed,
          out: b.out,
        })),
      };
    },
  };

  (window as unknown as { __billiards: typeof api }).__billiards = api;
}
