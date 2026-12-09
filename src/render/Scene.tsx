import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Match } from '../core/game/match';
import { liveRefs, useApp } from '../state/store';
import { AimLine } from './AimLine';
import { Balls } from './Balls';
import { CameraRig } from './CameraRig';
import { fromThree } from './coords';
import { Cue } from './Cue';
import { Table } from './Table';

function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const rt = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Lights({ length, width }: { length: number; width: number }) {
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight
        position={[0.3, 3.2, 0.5]}
        intensity={1.7}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-(length / 2 + 0.7)}
        shadow-camera-right={length / 2 + 0.7}
        shadow-camera-top={width / 2 + 0.7}
        shadow-camera-bottom={-(width / 2 + 0.7)}
        shadow-camera-near={0.5}
        shadow-camera-far={7}
        shadow-bias={-0.0004}
      />
      <pointLight position={[0, 2.6, 0]} intensity={1.1} distance={9} />
    </>
  );
}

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

  const toPhysics = (e: { point: { x: number; z: number } }) =>
    fromThree(e.point.x, e.point.z);

  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position-y={0.001}
      onPointerMove={(e) => {
        // 观察模式下鼠标只用于观察，不改变瞄准角
        if (observing) return;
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

export function Scene({ match }: { match: Match }) {
  const placing = useApp((s) => s.placing);
  const observing = useApp((s) => s.observing);
  const aimAssist = useApp((s) => s.aimAssist);
  const aimGuide = useApp((s) => s.aimGuide);
  const cameraMode = useApp((s) => s.cameraMode);
  const { length, width } = match.geometry;

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 42, near: 0.05, far: 60, position: [0, 3.2, 3.4] }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={['#0a0c0f']} />
      <fog attach="fog" args={['#0a0c0f', 9, 22]} />
      <StudioEnvironment />
      <Lights length={length} width={width} />
      <Table spec={match.spec} geometry={match.geometry} />
      <Balls match={match} />
      {/* 观察模式下隐藏球杆与瞄准线，避免遮挡视线 */}
      <Cue match={match} hidden={observing} />
      {/* 观察模式下隐藏球杆与瞄准线，避免遮挡视线 */}
      <AimLine match={match} visible={aimAssist && !observing} guide={aimGuide} />
      <CameraRig match={match} mode={cameraMode} observing={observing} />
      <PointerPlane match={match} placing={placing} observing={observing} />
      <GameLoop />
    </Canvas>
  );
}
