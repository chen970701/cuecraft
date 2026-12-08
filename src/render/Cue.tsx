import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Match } from '../core/game/match';
import { liveRefs } from '../state/store';
import { currentAimAngle } from './aim';

interface Props {
  match: Match;
  /** 观察模式下隐藏球杆，避免遮挡视线 */
  hidden?: boolean;
}

const LENGTH = 1.45;
const ELEVATION = 0.07; // 球杆仰角（弧度）

const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * 3D 球杆。完整表现：准备 → 后拉 → 前送 → 击球 → 跟进。
 * 动画只负责表现，物理冲击由击球意图在接触瞬间计算，与动画时长无关。
 */
export function Cue({ match, hidden = false }: Props) {
  const group = useRef<THREE.Group>(null);
  const R = match.spec.dimensions.ballRadius;

  const { shaft, ring, butt, tip } = useMemo(() => {
    const FRONT = 0.72; // 前肢（枫木）
    const BUTT = LENGTH - FRONT - 0.03; // 后把
    const s = new THREE.CylinderGeometry(0.0065, 0.011, FRONT, 24);
    s.rotateX(-Math.PI / 2);
    s.translate(0, 0, FRONT / 2);
    const r = new THREE.CylinderGeometry(0.0116, 0.0116, 0.03, 24);
    r.rotateX(-Math.PI / 2);
    r.translate(0, 0, FRONT + 0.015);
    const b = new THREE.CylinderGeometry(0.0112, 0.015, BUTT, 24);
    b.rotateX(-Math.PI / 2);
    b.translate(0, 0, FRONT + 0.03 + BUTT / 2);
    const t = new THREE.CylinderGeometry(0.0068, 0.0068, 0.02, 20);
    t.rotateX(-Math.PI / 2);
    t.translate(0, 0, -0.01);
    return { shaft: s, ring: r, butt: b, tip: t };
  }, []);

  const tipVec = useMemo(() => new THREE.Vector3(), []);
  const lookVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const cue = match.cueBall;
    // 摆放自由球时同样显示球杆：母球在场即可见，核心击球操作始终可见
    const visible =
      !hidden &&
      !cue.pocketed &&
      !cue.out &&
      (match.phase === 'aiming' || liveRefs.strike !== null);
    g.visible = visible;
    if (!visible) return;

    const angle = currentAimAngle(match);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    // 击球者视角的右侧（物理坐标）
    const rx = dy;
    const ry = -dx;

    const anim = liveRefs.strike;
    let gap = 0.06;
    if (anim) {
      const p = anim.intent.power / 100;
      const maxBack = 0.12 + 0.32 * p;
      if (anim.t < anim.prepare) {
        gap = 0.06 + 0.03 * (anim.t / anim.prepare);
      } else if (anim.t < anim.prepare + anim.back) {
        const k = (anim.t - anim.prepare) / anim.back;
        gap = 0.09 + maxBack * easeInOut(k);
      } else if (anim.t < anim.contactAt) {
        const k = (anim.t - anim.prepare - anim.back) / anim.forward;
        gap = (0.09 + maxBack) * (1 - k * k);
      } else {
        const k = Math.min(1, (anim.t - anim.contactAt) / anim.follow);
        gap = -0.04 * k;
      }
    }

    const tx = anim ? anim.intent.tipX : 0;
    const ty = anim ? anim.intent.tipY : 0;

    // 杆头位置：母球表面接触点（考虑击球点偏移）
    const px = cue.x - dx * (R + gap) + rx * tx * R;
    const py = cue.y - dy * (R + gap) + ry * tx * R;
    const pz = R + ty * R;
    tipVec.set(px, pz, -py);

    // 杆尾方向：与瞄准方向相反并略微上抬
    const cos = Math.cos(ELEVATION);
    const sin = Math.sin(ELEVATION);
    lookVec.set(px - dx * cos, pz + sin, -py + dy * cos);

    g.position.copy(tipVec);
    g.lookAt(lookVec);
  });

  return (
    <group ref={group}>
      <mesh geometry={shaft} castShadow>
        <meshStandardMaterial color="#d2b384" roughness={0.35} metalness={0.05} />
      </mesh>
      <mesh geometry={ring}>
        <meshStandardMaterial color="#b9905a" roughness={0.25} metalness={0.85} />
      </mesh>
      <mesh geometry={butt} castShadow>
        <meshStandardMaterial color="#2b1a10" roughness={0.3} metalness={0.1} />
      </mesh>
      <mesh geometry={tip}>
        <meshStandardMaterial color="#2a4d8f" roughness={0.8} />
      </mesh>
    </group>
  );
}
