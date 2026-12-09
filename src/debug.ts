import { perfStats, textureBytes, textureList } from '@/render/environments/perf';
import { ballRenderDebug } from '@/render/Balls';
import { cameraOverride, cameraState, debugView } from '@/render/CameraRig';
import { fromThree } from '@/render/coords';
import * as THREE from 'three';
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
    /** 调试用：屏幕坐标 → 台面物理坐标（核验触摸点击位置） */
    pickTable: (clientX: number, clientY: number) => {
      const { camera, domElement } = debugView;
      if (!camera || !domElement) return null;
      const rect = domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      const hit = new THREE.Vector3();
      if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.001), hit)) return null;
      const p = fromThree(hit.x, hit.z);
      return { x: p.x, y: p.y };
    },
    /** 调试用：当前相机轨道参数的只读快照（核验触摸缩放 / 旋转手势） */
    cameraState: () => ({ ...cameraState }),
    /** 调试用：最近一帧各球体的渲染位置与可见性（核验落袋动画） */
    renderBalls: () => ballRenderDebug.map((d) => ({ ...d })),
    /** 调试用：把某个球直接摆到指定物理坐标（仅用于自动化截图核验） */
    placeBall: (id: number, x: number, y: number) => {
      const match = useApp.getState().match;
      match?.sim.placeBall(id, x, y);
    },
    /** 调试用：指定瞄准方向（弧度）与力度并立即出杆，仍走完整的出杆动画与物理流程 */
    shoot: (angle: number, power: number) => {
      const state = useApp.getState();
      if (!state.match || state.match.phase !== 'aiming') return;
      liveRefs.aimAngle = angle;
      useApp.setState({ power, aimLocked: true, placing: false, revision: state.revision + 1 });
      state.requestShot();
    },
    /**
     * 调试用：直接指定俯视相机轨道参数（方位角 / 仰角 / 视距 / 观察中心），
     * 用于自动化截图核验近景。传 null 清除覆盖，恢复相机自身的参数。
     * 只在 overview 模式下生效，不参与任何业务逻辑。
     */
    setCamera: (
      o: Partial<{ azimuth: number; elevation: number; distance: number; tx: number; tz: number }> | null,
    ) => {
      for (const k of Object.keys(cameraOverride) as (keyof typeof cameraOverride)[]) {
        delete cameraOverride[k];
      }
      if (o) Object.assign(cameraOverride, o);
    },
  };

  (window as unknown as { __billiards: typeof api }).__billiards = api;
}
