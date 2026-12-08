import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import type { Match } from '../core/game/match';
import { computeAimLength, currentAimAngle } from './aim';

interface Props {
  match: Match;
  visible: boolean;
}

/** 瞄准线：从母球向前延伸的长直线，止于第一个几何障碍 */
export function AimLine({ match, visible }: Props) {
  const ref = useRef<THREE.Mesh>(null);
  const R = match.spec.dimensions.ballRadius;

  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const cue = match.cueBall;
    const show = visible && match.phase === 'aiming' && !cue.pocketed && !cue.out;
    mesh.visible = show;
    if (!show) return;

    const angle = currentAimAngle(match);
    const len = Math.max(0.01, computeAimLength(match, angle));
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    mesh.position.set(cue.x + (dx * len) / 2, R, -(cue.y + (dy * len) / 2));
    mesh.rotation.y = Math.atan2(dx, -dy);
    mesh.scale.z = len;
  });

  return (
    <mesh ref={ref}>
      <boxGeometry args={[0.005, 0.002, 1]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
    </mesh>
  );
}
