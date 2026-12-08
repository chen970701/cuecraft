import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Match } from '../core/game/match';
import { ballsForGame } from '../core/specs/balls';
import { quatToThree } from './coords';
import { makeBallTexture } from './textures';

interface Props {
  match: Match;
}

/** 球体：每帧直接从物理引擎读取位置与朝向，不做任何插值或动画模拟 */
export function Balls({ match }: Props) {
  const metas = useMemo(() => ballsForGame(match.config.game), [match.config.game]);
  const R = match.spec.dimensions.ballRadius;
  const meshes = useRef<(THREE.Mesh | null)[]>([]);

  const textures = useMemo(
    () => metas.map((m) => makeBallTexture(m, match.config.game)),
    [metas, match.config.game],
  );

  useEffect(
    () => () => {
      textures.forEach((t) => t.dispose());
    },
    [textures],
  );

  useFrame(() => {
    const balls = match.sim.balls;
    for (let i = 0; i < balls.length; i++) {
      const mesh = meshes.current[i];
      if (!mesh) continue;
      const b = balls[i];
      mesh.visible = !b.pocketed && !b.out;
      mesh.position.set(b.x, R, -b.y);
      const q = quatToThree(b.q);
      mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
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
            roughness={0.12}
            metalness={0}
            clearcoat={1}
            clearcoatRoughness={0.06}
            envMapIntensity={0.9}
          />
        </mesh>
      ))}
    </group>
  );
}
