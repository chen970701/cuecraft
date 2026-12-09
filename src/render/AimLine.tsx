import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import type { Match } from '../core/game/match';
import { computeAimGuide, currentAimAngle, guideLength } from './aim';

interface Props {
  match: Match;
  visible: boolean;
  /** 是否显示接触位置与目标球指向线（新手辅助，纯几何，不预测后续碰撞） */
  guide: boolean;
}

/**
 * 瞄准辅助：
 *  - 白色线：母球沿瞄准方向到第一个几何障碍；
 *  - 白色圆环：接触瞬间母球所在位置（"假想球"）；
 *  - 黄色线：目标球被撞后的大致运动方向（两球心连线，不考虑旋转、投掷效应与后续碰撞）。
 */
export function AimLine({ match, visible, guide }: Props) {
  const line = useRef<THREE.Mesh>(null);
  const ghost = useRef<THREE.Mesh>(null);
  const dir = useRef<THREE.Mesh>(null);
  const R = match.spec.dimensions.ballRadius;

  useFrame(() => {
    const l = line.current;
    const g = ghost.current;
    const d = dir.current;
    if (!l || !g || !d) return;

    const cue = match.cueBall;
    const show = visible && match.phase === 'aiming' && !cue.pocketed && !cue.out;
    l.visible = show;
    if (!show) {
      g.visible = false;
      d.visible = false;
      return;
    }

    const angle = currentAimAngle(match);
    const info = computeAimGuide(match, angle);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const len = Math.max(0.01, info.length);
    l.position.set(cue.x + (dx * len) / 2, R, -(cue.y + (dy * len) / 2));
    l.rotation.y = Math.atan2(dx, -dy);
    l.scale.z = len;

    const showGuide = guide && info.target !== null;
    g.visible = showGuide;
    d.visible = showGuide;
    if (!showGuide || !info.target) return;

    // 假想球：接触瞬间母球球心位置
    g.position.set(info.contactX, 0.003, -info.contactY);

    // 目标球指向线：从目标球边缘沿撞出方向，裁剪到台面内
    const total = guideLength(match, info.target.x, info.target.y, info.nx, info.ny);
    const drawLen = total - R;
    if (drawLen <= 0.01) {
      d.visible = false;
      return;
    }
    const sx = info.target.x + info.nx * R;
    const sy = info.target.y + info.ny * R;
    d.position.set(sx + (info.nx * drawLen) / 2, 0.003, -(sy + (info.ny * drawLen) / 2));
    d.rotation.y = Math.atan2(info.nx, -info.ny);
    d.scale.z = drawLen;
  });

  return (
    <group>
      <mesh ref={line} visible={false}>
        <boxGeometry args={[0.005, 0.002, 1]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
      </mesh>
      <mesh ref={ghost} visible={false} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[R * 0.88, R, 48]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.5} />
      </mesh>
      <mesh ref={dir} visible={false}>
        <boxGeometry args={[0.004, 0.002, 1]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.85} />
      </mesh>
    </group>
  );
}
