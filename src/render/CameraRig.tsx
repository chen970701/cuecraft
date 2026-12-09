import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Match } from '../core/game/match';
import type { CameraMode } from '../state/store';
import { liveRefs } from '../state/store';
import type { CameraBounds } from './environments/types';
import { currentAimAngle } from './aim';

interface Props {
  match: Match;
  mode: CameraMode;
  /** 自由观察模式：左键拖动平移，鼠标移动不再改变瞄准角 */
  observing: boolean;
  /** 相机活动边界：始终留在房间内部，避免穿墙或被环境遮挡 */
  bounds: CameraBounds;
  /** 移动端：竖屏时按画面宽高比拉远默认视距，保证整张球台可见 */
  mobile?: boolean;
}

/**
 * 调试用：直接指定相机轨道参数（仅在 ?debug 下由调试钩子写入，用于自动化截图核验）。
 * 不参与任何业务逻辑，缺省字段保持相机自身的值。
 */
export const cameraOverride: Partial<{ azimuth: number; elevation: number; distance: number; tx: number; tz: number }> = {};

/** 调试用：每帧同步一次真实的相机轨道状态，供自动化测试核验手势（只读，不影响渲染） */
export const cameraState: { azimuth: number; elevation: number; distance: number; tx: number; tz: number } = {
  azimuth: 0,
  elevation: 0.9,
  distance: 4,
  tx: 0,
  tz: 0,
};

/** 调试用：当前相机与画布引用，供自动化测试把屏幕坐标换算成台面坐标 */
export const debugView: { camera: THREE.Camera | null; domElement: HTMLElement | null } = {
  camera: null,
  domElement: null,
};

/**
 * 相机可操作的条件：瞄准阶段或球滚动期间（观察模式），且没有出杆动画。
 * 出杆动画期间（准备/后拉/前送/击球/跟进）相机保持不动；
 * 出杆动画结束后自动进入观察模式，球滚动期间可自由平移 / 旋转 / 缩放看球局。
 */
const canOperate = (match: Match): boolean =>
  (match.phase === 'aiming' || match.phase === 'simulating') && !liveRefs.strike;

/**
 * 摄像机：
 *  - overview：斜上方俯视。右键拖动旋转、滚轮缩放；观察模式下左键拖动平移；
 *  - firstPerson：母球后方的真实击球视角。
 * 击球开始后相机完全固定，不跟随母球、不自动切换镜头。
 */
export function CameraRig({ match, mode, observing, bounds, mobile = false }: Props) {
  const { camera, gl } = useThree();
  const orbit = useRef({ azimuth: 0, elevation: 0.9, distance: 4.0, tx: 0, tz: 0 });
  const pos = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  const frozen = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), valid: false });
  const lastReset = useRef(liveRefs.viewReset);

  const { length, width, halfLength, halfWidth } = match.geometry;
  // 竖屏横向视野很窄（fov 是垂直方向），把球台长边转到屏幕纵向，整张台与开球线区才都在画面内。
  // 桌面端 `mobile=false`，方位角、视距与取景偏移都保持原样。
  const aspect = (gl.domElement.clientWidth || 1) / (gl.domElement.clientHeight || 1);
  const portrait = mobile && aspect < 1;
  const defaultOrbit = (): typeof orbit.current => ({
    azimuth: portrait ? Math.PI / 2 : 0,
    elevation: 0.9,
    distance: Math.max(4.0, length * 1.62),
    tx: 0,
    tz: 0,
  });

  // 切换玩法：回到默认视角
  useEffect(() => {
    orbit.current = defaultOrbit();
    frozen.current.valid = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, length, portrait]);

  // 手动复位视角
  useEffect(() => {
    if (lastReset.current === liveRefs.viewReset) return;
    lastReset.current = liveRefs.viewReset;
    orbit.current = defaultOrbit();
    frozen.current.valid = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // 注意：进入 / 退出观察模式都不改动 orbit（平移、旋转、缩放），
  // 这样观察完台面返回瞄准时视角与离开前完全一致；需要回到标准画面时用「复位视角」。

  useEffect(() => {
    const el = gl.domElement;
    let drag: 'rotate' | 'pan' | null = null;
    let lastX = 0;
    let lastY = 0;
    // 触摸：记录按下的手指；两指时进入捏合 / 旋转 / 平移手势
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { dist: number; angle: number; cx: number; cy: number } | null = null;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    // 画面中心在台面上的偏移（让球桌避开底部控制区），两种模式下保持一致
    const lookOffset = portrait ? 0 : width * 0.16;

    const firstTwo = (): [{ x: number; y: number }, { x: number; y: number }] | null => {
      const pts = [...touches.values()];
      return pts.length >= 2 ? [pts[0], pts[1]] : null;
    };
    const pinchState = () => {
      const pair = firstTwo();
      if (!pair) return null;
      const [a, b] = pair;
      return {
        dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
      };
    };

    /** 屏幕像素位移 → 台面平移（鼠标拖动与双指拖动共用同一套换算） */
    const applyPan = (dx: number, dy: number): void => {
      const o = orbit.current;
      const h = el.clientHeight || 1;
      const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 42;
      const worldPerPixel = (2 * o.distance * Math.tan((fov * Math.PI) / 360)) / h;
      const rx = Math.cos(o.azimuth);
      const rz = -Math.sin(o.azimuth);
      const fx = -Math.sin(o.azimuth);
      const fz = -Math.cos(o.azimuth);
      o.tx += (-dx * rx + dy * fx) * worldPerPixel;
      o.tz += (-dx * rz + dy * fz) * worldPerPixel;
      o.tx = Math.max(-halfLength, Math.min(halfLength, o.tx));
      o.tz = Math.max(-halfWidth, Math.min(halfWidth, o.tz));
    };

    const onDown = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size >= 2) {
          drag = null;
          pinch = pinchState();
          liveRefs.touchGestureUntil = performance.now() + 350;
          e.preventDefault();
          return;
        }
      }
      if (!canOperate(match)) return;
      if (e.button === 2 || e.button === 1) {
        drag = 'rotate';
      } else if (e.button === 0 && observing) {
        drag = 'pan';
      } else {
        // 触屏单指在非观察模式下留给台面做瞄准 / 放球，不接管相机
        return;
      }
      lastX = e.clientX;
      lastY = e.clientY;
      e.preventDefault();
    };

    const onMove = (e: PointerEvent): void => {
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size >= 2 && pinch) {
          if (!canOperate(match)) return;
          const next = pinchState();
          if (!next) return;
          const o = orbit.current;
          // 捏合缩放：两指拉开 → 视距缩短；靠拢 → 视距拉远
          const oldDist = o.distance;
          const newDist = Math.min(8, Math.max(0.4, oldDist * (pinch.dist / next.dist)));
          if (newDist !== oldDist) {
            if (mode === 'overview' && observing) {
              const rect = el.getBoundingClientRect();
              ndc.set(
                ((next.cx - rect.left) / rect.width) * 2 - 1,
                -((next.cy - rect.top) / rect.height) * 2 + 1,
              );
              raycaster.setFromCamera(ndc, camera);
              if (raycaster.ray.intersectPlane(tablePlane, hit)) {
                const k = newDist / oldDist;
                o.tx = hit.x + (o.tx - hit.x) * k;
                o.tz = hit.z + (o.tz + lookOffset - hit.z) * k - lookOffset;
              }
            }
            o.distance = newDist;
          }
          // 双指旋转：手指连线转多少，台面就反向转多少
          if (mode === 'overview') {
            let da = next.angle - pinch.angle;
            if (da > Math.PI) da -= 2 * Math.PI;
            if (da < -Math.PI) da += 2 * Math.PI;
            o.azimuth -= da;
          }
          // 双指整体拖动 = 平移（观察模式下更直观）
          applyPan(next.cx - pinch.cx, next.cy - pinch.cy);
          pinch = next;
          liveRefs.touchGestureUntil = performance.now() + 350;
          e.preventDefault();
          return;
        }
      }
      if (!drag) return;
      if (!canOperate(match)) {
        drag = null;
        return;
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (drag === 'rotate') {
        orbit.current.azimuth -= dx * 0.005;
        orbit.current.elevation = Math.min(
          1.52,
          Math.max(0.2, orbit.current.elevation + dy * 0.004),
        );
        return;
      }
      applyPan(dx, dy);
    };

    const onUp = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') {
        touches.delete(e.pointerId);
        if (touches.size < 2) pinch = null;
      }
      drag = null;
    };

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      if (!canOperate(match)) return;
      const o = orbit.current;
      const oldDist = o.distance;
      const newDist = Math.min(8, Math.max(0.4, oldDist + e.deltaY * 0.002));
      if (newDist === oldDist) return;

      if (mode === 'overview' && observing) {
        const rect = el.getBoundingClientRect();
        ndc.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.ray.intersectPlane(tablePlane, hit)) {
          const k = newDist / oldDist;
          o.tx = hit.x + (o.tx - hit.x) * k;
          o.tz = hit.z + (o.tz + lookOffset - hit.z) * k - lookOffset;
          o.tx = Math.max(-halfLength, Math.min(halfLength, o.tx));
          o.tz = Math.max(-halfWidth, Math.min(halfWidth, o.tz));
        }
      }
      o.distance = newDist;
    };

    const onContext = (e: Event): void => e.preventDefault();

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', onContext);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('contextmenu', onContext);
    };
  }, [gl, camera, match, observing, mode, halfLength, halfWidth, width, portrait]);

  useFrame(() => {
    debugView.camera = camera;
    debugView.domElement = gl.domElement;
    Object.assign(cameraState, orbit.current);
    const cue = match.cueBall;
    const aiming = canOperate(match);

    if (mode === 'firstPerson') {
      const angle = currentAimAngle(match);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const R = match.spec.dimensions.ballRadius;
      pos.set(cue.x - dx * 0.85, R + 0.34, -(cue.y - dy * 0.85));
      look.set(cue.x + dx * 0.7, R * 0.9, -(cue.y + dy * 0.7));
    } else {
      // 调试覆盖只影响调试截图，不参与任何业务逻辑；缺省字段保持相机自身的值
      const { azimuth, elevation, distance, tx, tz } = { ...orbit.current, ...cameraOverride };
      pos.set(
        tx + Math.cos(elevation) * Math.sin(azimuth) * distance,
        Math.sin(elevation) * distance,
        tz + Math.cos(elevation) * Math.cos(azimuth) * distance,
      );
      look.set(tx, 0, tz + (cameraOverride.tz === undefined ? width * 0.16 : 0));
    }

    // 相机始终留在房间内部：不会穿墙，也不会被靠墙的家具挡住球桌
    pos.x = Math.min(bounds.maxX, Math.max(bounds.minX, pos.x));
    pos.y = Math.min(bounds.maxY, Math.max(bounds.minY, pos.y));
    pos.z = Math.min(bounds.maxZ, Math.max(bounds.minZ, pos.z));

    if (aiming || !frozen.current.valid) {
      frozen.current.pos.copy(pos);
      frozen.current.look.copy(look);
      frozen.current.valid = true;
    }

    camera.position.copy(frozen.current.pos);
    camera.lookAt(frozen.current.look);
  });

  return null;
}
