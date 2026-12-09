import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Match } from '../core/game/match';
import { ballsForGame } from '../core/specs/balls';
import { quatToThree } from './coords';
import { useEnvTexture } from './envMap';
import { registerTexture, unregisterTexture } from './environments/perf';
import { makeContactShadowTexture } from './table/textures';
import { makeBallTexture } from './textures';

interface Props {
  match: Match;
}

interface DropAnim {
  t: number;
  /** 开始下落时的位置（物理坐标） */
  x: number;
  y: number;
  /** 目标袋口圆心（物理坐标） */
  px: number;
  py: number;
}

/** 下落动画时长与重力（仅用于表现，不影响任何物理结果） */
const DROP_MOVE = 0.14;
const DROP_GRAVITY = 9.81;
const DROP_HIDE = 0.17;

/**
 * 调试用：最近一帧各球体的渲染位置与可见性（仅在 ?debug 下由调试钩子读取，
 * 用于自动化核验落袋动画与接触阴影，不参与任何业务逻辑）。
 */
export const ballRenderDebug: { id: number; x: number; y: number; z: number; visible: boolean }[] = [];

/**
 * 球体：每帧直接从物理引擎读取位置与朝向，不做任何插值或动画模拟。
 *
 * 唯一的视觉动画是「落袋」：物理引擎给出落袋事件后，球体滚向袋心并下坠进袋井，
 * 用来衔接物理落袋事件与画面；该动画不写回物理状态。
 */
export function Balls({ match }: Props) {
  const metas = useMemo(() => ballsForGame(match.config.game), [match.config.game]);
  const R = match.spec.dimensions.ballRadius;
  // 显式持有环境贴图：球面反射强度不随房间环境强度变化，三种环境下球体质感保持一致
  const env = useEnvTexture();
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const anims = useRef<(DropAnim | null)[]>([]);
  const wasPocketed = useRef<boolean[]>([]);

  const textures = useMemo(
    () => metas.map((m) => makeBallTexture(m, match.config.game)),
    [metas, match.config.game],
  );

  const shadow = useMemo(() => {
    const tex = makeContactShadowTexture();
    registerTexture('balls-contact-shadow', tex);
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    });
    const inst = new THREE.InstancedMesh(geo, mat, metas.length);
    inst.frustumCulled = false;
    inst.renderOrder = 1;
    return inst;
  }, [metas.length]);

  useEffect(
    () => () => {
      textures.forEach((t) => t.dispose());
    },
    [textures],
  );

  useEffect(
    () => () => {
      shadow.geometry.dispose();
      const mat = shadow.material as THREE.MeshBasicMaterial;
      if (mat.map) unregisterTexture(mat.map);
      mat.dispose();
      shadow.dispose();
    },
    [shadow],
  );

  const mat4 = useMemo(() => new THREE.Matrix4(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const balls = match.sim.balls;
    const pockets = match.geometry.pockets;
    const shadowSize = R * 3.8;
    for (let i = 0; i < balls.length; i++) {
      const mesh = meshes.current[i];
      if (!mesh) continue;
      const b = balls[i];
      const was = wasPocketed.current[i] === true;
      let shadowVisible = false;
      let sx = b.x;
      let sy = b.y;

      if (b.pocketed) {
        if (!was) {
          const p = b.pocketId !== null ? pockets[b.pocketId] : undefined;
          anims.current[i] = { t: 0, x: b.x, y: b.y, px: p ? p.x : b.x, py: p ? p.y : b.y };
        }
        const a = anims.current[i];
        if (a) {
          // 单帧最多推进 1/15 s：帧率很低时动画不会被一帧跳过，仍能看到球滚进袋口
          a.t += Math.min(delta, 1 / 15);
          const k = Math.min(1, a.t / DROP_MOVE);
          const ease = 1 - (1 - k) * (1 - k);
          sx = a.x + (a.px - a.x) * ease;
          sy = a.y + (a.py - a.y) * ease;
          const drop = 0.5 * DROP_GRAVITY * a.t * a.t;
          mesh.visible = drop < DROP_HIDE;
          mesh.position.set(sx, R - drop, -sy);
          const q = quatToThree(b.q);
          quat.set(q.x, q.y, q.z, q.w);
          mesh.quaternion.copy(quat);
        } else {
          mesh.visible = false;
        }
      } else if (b.out) {
        mesh.visible = false;
        anims.current[i] = null;
      } else {
        anims.current[i] = null;
        mesh.visible = true;
        sx = b.x;
        sy = b.y;
        mesh.position.set(b.x, R, -b.y);
        const q = quatToThree(b.q);
        mesh.quaternion.set(q.x, q.y, q.z, q.w);
        shadowVisible = true;
      }
      wasPocketed.current[i] = b.pocketed;

      const dbg = ballRenderDebug[i] ?? (ballRenderDebug[i] = { id: b.id, x: 0, y: 0, z: 0, visible: false });
      dbg.x = mesh.position.x;
      dbg.y = mesh.position.y;
      dbg.z = mesh.position.z;
      dbg.visible = mesh.visible;

      // 接触阴影：球与台呢接触处的柔和暗部（环境遮蔽的近似）
      if (shadowVisible) {
        pos.set(sx, 0.0009, -sy);
        scale.set(shadowSize, 1, shadowSize);
      } else {
        pos.set(0, -10, 0);
        scale.set(0, 0, 0);
      }
      mat4.compose(pos, quat.identity(), scale);
      shadow.setMatrixAt(i, mat4);
    }
    shadow.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {metas.map((meta, i) => (
        <mesh
          key={meta.id}
          ref={(el) => {
            meshes.current[i] = el;
          }}
          castShadow
          receiveShadow
        >
          <sphereGeometry args={[R, 48, 32]} />
          <meshPhysicalMaterial
            map={textures[i]}
            envMap={env}
            envMapIntensity={0.85}
            roughness={0.12}
            metalness={0}
            clearcoat={1}
            clearcoatRoughness={0.06}
          />
        </mesh>
      ))}
      <primitive object={shadow} />
    </group>
  );
}
