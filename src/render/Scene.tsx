import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Match } from '../core/game/match';
import { liveRefs, useApp } from '../state/store';
import { AimLine } from './AimLine';
import { Balls } from './Balls';
import { CameraRig } from './CameraRig';
import { fromThree } from './coords';
import { Cue } from './Cue';
import { Environment, Reflections } from './environments/Environment';
import { PerfProbe } from './environments/PerfProbe';
import { cameraBounds, THEMES } from './environments/themes';
import { Table } from './Table';

/** 台面平面上的指针事件：移动鼠标瞄准，锁定后改用方向键微调；放置自由球时点击摆放母球 */
function PointerPlane({
  match,
  placing,
  observing,
}: {
  match: Match;
  placing: boolean;
  observing: boolean;
}) {
  const placeCueBall = useApp((s) => s.placeCueBall);
  const toggleAimLock = useApp((s) => s.toggleAimLock);
  // 触屏：拖动是瞄准 / 放球，只有轻点才算「点击台面」；避免拖完手指误锁定瞄准
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const touchMoved = useRef(false);

  const toPhysics = (e: { point: { x: number; z: number } }) =>
    fromThree(e.point.x, e.point.z);

  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position-y={0.001}
      onPointerDown={(e) => {
        if (e.pointerType === 'touch') {
          touchStart.current = { x: e.clientX, y: e.clientY };
          touchMoved.current = false;
        }
      }}
      onPointerMove={(e) => {
        if (touchStart.current && e.pointerType === 'touch') {
          if (Math.hypot(e.clientX - touchStart.current.x, e.clientY - touchStart.current.y) > 10) {
            touchMoved.current = true;
          }
        }
        // 观察模式下鼠标只用于观察，不改变瞄准角
        if (observing) return;
        // 双指捏合 / 旋转期间不改瞄准方向
        if (performance.now() < liveRefs.touchGestureUntil) return;
        const p = toPhysics(e);
        if (placing) {
          if (match.canPlaceCueBall(p.x, p.y)) match.sim.placeBall(0, p.x, p.y);
          return;
        }
        // 瞄准已锁定：鼠标移动不再改变方向，避免微调时被鼠标带偏
        if (useApp.getState().aimLocked) return;
        const cue = match.cueBall;
        if (cue.pocketed || cue.out) return;
        const dx = p.x - cue.x;
        const dy = p.y - cue.y;
        if (Math.hypot(dx, dy) < 0.02) return;
        liveRefs.aimAngle = Math.atan2(dy, dx);
      }}
      onClick={(e) => {
        if (touchMoved.current) {
          touchMoved.current = false;
          return;
        }
        if (performance.now() < liveRefs.touchGestureUntil) return;
        if (observing) return;
        if (placing) {
          const p = toPhysics(e);
          placeCueBall(p.x, p.y);
          return;
        }
        // 瞄准阶段点击台面 = 锁定 / 解锁瞄准方向
        toggleAimLock();
      }}
    >
      <planeGeometry args={[12, 12]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

function GameLoop() {
  const tick = useApp((s) => s.tick);
  // 允许单帧最多推进 0.25 s 的物理时间：低帧率下仍保持与真实时间同步，
  // 且由于物理使用固定步长累加器，帧率不影响任何计算结果。
  useFrame((_, delta) => tick(Math.min(delta, 0.25)));
  return null;
}

export function Scene({ match, mobile = false }: { match: Match; mobile?: boolean }) {
  const placing = useApp((s) => s.placing);
  const observing = useApp((s) => s.observing);
  const aimAssist = useApp((s) => s.aimAssist);
  const aimGuide = useApp((s) => s.aimGuide);
  const cameraMode = useApp((s) => s.cameraMode);
  const environment = useApp((s) => s.environment);
  const { length, width } = match.geometry;
  const bounds = useMemo(() => cameraBounds(THEMES[environment]), [environment]);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 42, near: 0.05, far: 60, position: [0, 3.2, 3.4] }}
      gl={{ antialias: true }}
    >
      <Reflections />
      <Environment id={environment} length={length} width={width} />
      <Table spec={match.spec} geometry={match.geometry} />
      <Balls match={match} />
      {/* 观察模式下隐藏球杆与瞄准线，避免遮挡视线 */}
      <Cue match={match} hidden={observing} />
      {/* 观察模式下隐藏球杆与瞄准线，避免遮挡视线 */}
      <AimLine match={match} visible={aimAssist && !observing} guide={aimGuide} />
      <CameraRig match={match} mode={cameraMode} observing={observing} bounds={bounds} mobile={mobile} />
      <PointerPlane match={match} placing={placing} observing={observing} />
      <PerfProbe environment={environment} />
      <GameLoop />
    </Canvas>
  );
}
