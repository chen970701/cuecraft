import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { boxGeo, cylGeo, glowMat, planeGeo, sphereGeo, stdMat, torusGeo } from './shared';
import { FLOOR_Y } from './themes';

/**
 * 家具与灯具组件库。
 *
 * 约定：
 * - 落地家具用 at = [x, z] 定位（y 固定为地面），壁挂物另给 y（离地高度）；
 * - rotationY 决定朝向：0 表示朝 +z，Math.PI 朝 -z，Math.PI/2 朝 +x，-Math.PI/2 朝 -x；
 * - 家具不投射阴影（主光阴影只覆盖球桌区域），以节省阴影通道开销；
 * - 悬在球桌上方的灯具 / 桁架在相机高于它们时自动隐藏，永远不会遮挡球桌。
 */

/**
 * 遮挡保护：被包裹的物体如果挡在「相机 → 球桌」之间，或相机已经贴到它身上，
 * 就自动隐藏。这样环境在任何视角下都不会遮挡球桌或干扰瞄准。
 */
export function OcclusionGuard({
  center,
  radius,
  children,
}: {
  center: [number, number, number];
  radius: number;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group | null>(null);
  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g) return;
    const c = camera.position;
    // 指向球桌中心（台面原点）的线段
    const dx = -c.x;
    const dy = -c.y;
    const dz = -c.z;
    const len2 = dx * dx + dy * dy + dz * dz || 1;
    const px = center[0] - c.x;
    const py = center[1] - c.y;
    const pz = center[2] - c.z;
    const t = (px * dx + py * dy + pz * dz) / len2;
    let hide = false;
    if (t > 0.02 && t < 0.98) {
      const perp = Math.hypot(px - dx * t, py - dy * t, pz - dz * t);
      if (perp < radius) hide = true;
    }
    // 相机贴近时隐藏，避免穿模
    if (Math.hypot(px, py, pz) < radius) hide = true;
    g.visible = !hide;
  });
  return <group ref={ref}>{children}</group>;
}

interface InstancesProps {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
}

/** 重复物体的实例化渲染（一个 draw call） */
function Instances({ geometry, material, matrices }: InstancesProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
  }, [matrices]);
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} />;
}

function mat4(x: number, y: number, z: number): THREE.Matrix4 {
  return new THREE.Matrix4().makeTranslation(x, y, z);
}

/* ------------------------------------------------------------------ 沙发 / 座椅 */

interface SofaProps {
  at: [number, number];
  rotationY?: number;
  width?: number;
  color?: string;
  legColor?: string;
}

export function Sofa({ at, rotationY = 0, width = 2.2, color = '#3a3f47', legColor = '#1b1b1b' }: SofaProps) {
  const depth = 0.92;
  const seat = stdMat({ color, roughness: 0.88 });
  const leg = stdMat({ color: legColor, roughness: 0.5 });
  const legX = width / 2 - 0.1;
  const legZ = depth / 2 - 0.1;
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 0.27, 0.05]} geometry={boxGeo(width, 0.38, depth - 0.1)} material={seat} />
      <mesh position={[0, 0.64, -depth / 2 + 0.1]} geometry={boxGeo(width, 0.62, 0.2)} material={seat} />
      <mesh position={[-width / 2 + 0.09, 0.42, 0]} geometry={boxGeo(0.18, 0.56, depth)} material={seat} />
      <mesh position={[width / 2 - 0.09, 0.42, 0]} geometry={boxGeo(0.18, 0.56, depth)} material={seat} />
      {[
        [-legX, -legZ],
        [legX, -legZ],
        [-legX, legZ],
        [legX, legZ],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.04, z]} geometry={boxGeo(0.06, 0.08, 0.06)} material={leg} />
      ))}
    </group>
  );
}

export function Armchair({ at, rotationY = 0, color = '#3a3f47' }: Omit<SofaProps, 'width' | 'legColor'>) {
  return <Sofa at={at} rotationY={rotationY} width={0.98} color={color} />;
}

interface ChairProps {
  at: [number, number];
  rotationY?: number;
  color?: string;
  frameColor?: string;
}

/** 简单椅子（赛事场馆的选手椅 / 裁判椅） */
export function PlayerChair({ at, rotationY = 0, color = '#1d2733', frameColor = '#30363f' }: ChairProps) {
  const seat = stdMat({ color, roughness: 0.8 });
  const frame = stdMat({ color: frameColor, roughness: 0.4, metalness: 0.6 });
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 0.46, 0]} geometry={boxGeo(0.46, 0.06, 0.46)} material={seat} />
      <mesh position={[0, 0.76, -0.2]} geometry={boxGeo(0.46, 0.36, 0.05)} material={seat} />
      {[
        [-0.2, -0.2],
        [0.2, -0.2],
        [-0.2, 0.2],
        [0.2, 0.2],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.22, z]} geometry={boxGeo(0.035, 0.44, 0.035)} material={frame} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ 桌 / 柜 / 地毯 */

interface TableProps {
  at: [number, number];
  rotationY?: number;
  w?: number;
  d?: number;
  topColor?: string;
  legColor?: string;
}

export function CoffeeTable({ at, rotationY = 0, w = 1.1, d = 0.6, topColor = '#2c2f36', legColor = '#15171a' }: TableProps) {
  const top = stdMat({ color: topColor, roughness: 0.35, metalness: 0.1 });
  const leg = stdMat({ color: legColor, roughness: 0.5, metalness: 0.4 });
  const lx = w / 2 - 0.06;
  const lz = d / 2 - 0.06;
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 0.42, 0]} geometry={boxGeo(w, 0.04, d)} material={top} />
      {[
        [-lx, -lz],
        [lx, -lz],
        [-lx, lz],
        [lx, lz],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.2, z]} geometry={boxGeo(0.04, 0.4, 0.04)} material={leg} />
      ))}
    </group>
  );
}

export function Rug({ at, w, d, color, rotationY = 0 }: { at: [number, number]; w: number; d: number; color: string; rotationY?: number }) {
  const mat = stdMat({ color, roughness: 0.98 });
  return (
    <mesh
      position={[at[0], FLOOR_Y + 0.006, at[1]]}
      rotation={[-Math.PI / 2, 0, rotationY]}
      geometry={planeGeo(w, d)}
      material={mat}
      receiveShadow
    />
  );
}

export function MediaConsole({ at, rotationY = 0, w = 2.0, color = '#2a2d33' }: { at: [number, number]; rotationY?: number; w?: number; color?: string }) {
  const body = stdMat({ color, roughness: 0.5 });
  const leg = stdMat({ color: '#121212', roughness: 0.5 });
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 0.3, 0]} geometry={boxGeo(w, 0.44, 0.42)} material={body} />
      <mesh position={[-w / 2 + 0.12, 0.04, 0]} geometry={boxGeo(0.05, 0.08, 0.36)} material={leg} />
      <mesh position={[w / 2 - 0.12, 0.04, 0]} geometry={boxGeo(0.05, 0.08, 0.36)} material={leg} />
    </group>
  );
}

/* ------------------------------------------------------------------ 墙面装饰 */

interface WallItemProps {
  at: [number, number];
  y: number;
  rotationY?: number;
  w: number;
  h: number;
  material: THREE.Material;
  frameColor?: string;
  depth?: number;
}

/** 壁挂屏幕 / 装饰画：外框 + 贴图平面 */
export function WallPanel({ at, y, rotationY = 0, w, h, material, frameColor = '#16181c', depth = 0.04 }: WallItemProps) {
  const frame = stdMat({ color: frameColor, roughness: 0.5 });
  return (
    <group position={[at[0], FLOOR_Y + y, at[1]]} rotation-y={rotationY}>
      <mesh geometry={boxGeo(w + 0.06, h + 0.06, depth)} material={frame} />
      <mesh position={[0, 0, depth / 2 + 0.002]} geometry={planeGeo(w, h)} material={material} />
    </group>
  );
}

/** 壁灯：灯座 + 发光体 */
export function Sconce({ at, y, rotationY = 0, color = '#ffd9a0' }: { at: [number, number]; y: number; rotationY?: number; color?: string }) {
  const base = stdMat({ color: '#2b2118', roughness: 0.4, metalness: 0.5 });
  return (
    <group position={[at[0], FLOOR_Y + y, at[1]]} rotation-y={rotationY}>
      <mesh geometry={boxGeo(0.12, 0.26, 0.05)} material={base} />
      <mesh position={[0, 0, 0.05]} geometry={boxGeo(0.09, 0.2, 0.06)} material={glowMat(color)} />
    </group>
  );
}

/** 球杆架：背板 + 若干球杆 */
export function CueRack({ at, rotationY = 0, color = '#3a2a1c' }: { at: [number, number]; rotationY?: number; color?: string }) {
  const board = stdMat({ color, roughness: 0.5 });
  const cue = stdMat({ color: '#d9b98a', roughness: 0.35 });
  const butt = stdMat({ color: '#1d1d1f', roughness: 0.4 });
  const cues = [-0.16, -0.08, 0, 0.08, 0.16];
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 0.85, 0]} geometry={boxGeo(0.5, 1.7, 0.05)} material={board} />
      <mesh position={[0, 1.6, 0.05]} geometry={boxGeo(0.46, 0.04, 0.08)} material={board} />
      <mesh position={[0, 0.12, 0.05]} geometry={boxGeo(0.46, 0.04, 0.08)} material={board} />
      {cues.map((x, i) => (
        <group key={i} position={[x, 0.86, 0.06]}>
          <mesh position={[0, 0.25, 0]} geometry={cylGeo(0.006, 0.011, 0.98, 8)} material={cue} />
          <mesh position={[0, -0.36, 0]} geometry={cylGeo(0.011, 0.015, 0.42, 8)} material={butt} />
        </group>
      ))}
    </group>
  );
}

/** 绿植：花盆 + 三团叶冠 */
export function Plant({ at, scale = 1, potColor = '#3b3f45' }: { at: [number, number]; scale?: number; potColor?: string }) {
  const pot = stdMat({ color: potColor, roughness: 0.7 });
  const leaf = stdMat({ color: '#2f6b3c', roughness: 0.9 });
  const leaf2 = stdMat({ color: '#3b7d48', roughness: 0.9 });
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} scale={scale}>
      <mesh position={[0, 0.2, 0]} geometry={cylGeo(0.2, 0.15, 0.4, 14)} material={pot} />
      <mesh position={[0, 0.85, 0]} geometry={cylGeo(0.025, 0.03, 0.7, 8)} material={stdMat({ color: '#5b4632', roughness: 0.9 })} />
      <mesh position={[0, 1.25, 0]} geometry={sphereGeo(0.34, 12, 10)} material={leaf} />
      <mesh position={[0.18, 1.05, 0.1]} geometry={sphereGeo(0.24, 10, 8)} material={leaf2} />
      <mesh position={[-0.16, 1.1, -0.12]} geometry={sphereGeo(0.26, 10, 8)} material={leaf2} />
    </group>
  );
}

/* ------------------------------------------------------------------ 吧台区 */

export function BarCounter({ at, rotationY = 0, length = 3.2, bodyColor = '#3a2416', topColor = '#1a1a1c' }: { at: [number, number]; rotationY?: number; length?: number; bodyColor?: string; topColor?: string }) {
  const body = stdMat({ color: bodyColor, roughness: 0.55 });
  const top = stdMat({ color: topColor, roughness: 0.25, metalness: 0.2 });
  const trim = stdMat({ color: '#b08d57', roughness: 0.3, metalness: 0.8 });
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 0.525, 0]} geometry={boxGeo(length, 1.05, 0.6)} material={body} />
      <mesh position={[0, 1.075, 0.04]} geometry={boxGeo(length + 0.1, 0.05, 0.74)} material={top} />
      <mesh position={[0, 0.18, 0.31]} geometry={boxGeo(length, 0.04, 0.03)} material={trim} />
    </group>
  );
}

/** 吧台酒架：背板 + 三层搁板 + 实例化酒瓶 */
export function BarShelf({ at, rotationY = 0, length = 3.0, woodColor = '#2e1c11' }: { at: [number, number]; rotationY?: number; length?: number; woodColor?: string }) {
  const wood = stdMat({ color: woodColor, roughness: 0.5 });
  const bottleGeo = cylGeo(0.035, 0.04, 0.28, 10);
  const bottleMats = [
    stdMat({ color: '#2e5d3a', roughness: 0.2, metalness: 0.1 }),
    stdMat({ color: '#7a4a1e', roughness: 0.2, metalness: 0.1 }),
    stdMat({ color: '#c9c2b0', roughness: 0.25, metalness: 0.1 }),
  ];
  const shelves = [0.95, 1.35, 1.75];
  const matrices = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (const sy of shelves) {
      const n = Math.floor(length / 0.16);
      for (let i = 0; i < n; i++) {
        const x = -length / 2 + 0.1 + i * 0.16;
        out.push(mat4(x, sy + 0.16, 0.09));
      }
    }
    return out;
  }, [length]);
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 1.35, 0]} geometry={boxGeo(length, 1.5, 0.06)} material={wood} />
      {shelves.map((sy, i) => (
        <mesh key={i} position={[0, sy, 0.09]} geometry={boxGeo(length - 0.06, 0.03, 0.18)} material={wood} />
      ))}
      {bottleMats.map((m, i) => (
        <Instances
          key={i}
          geometry={bottleGeo}
          material={m}
          matrices={matrices.filter((_, idx) => idx % bottleMats.length === i)}
        />
      ))}
    </group>
  );
}

export function Stool({ at, color = '#5b2a2a' }: { at: [number, number]; color?: string }) {
  const seat = stdMat({ color, roughness: 0.6 });
  const metal = stdMat({ color: '#8a8f98', roughness: 0.3, metalness: 0.8 });
  return (
    <group position={[at[0], FLOOR_Y, at[1]]}>
      <mesh position={[0, 0.74, 0]} geometry={cylGeo(0.18, 0.18, 0.07, 16)} material={seat} />
      <mesh position={[0, 0.37, 0]} geometry={cylGeo(0.025, 0.025, 0.7, 8)} material={metal} />
      <mesh position={[0, 0.015, 0]} geometry={cylGeo(0.2, 0.22, 0.03, 16)} material={metal} />
    </group>
  );
}

/** 奖杯陈列柜 */
export function TrophyShelf({ at, rotationY = 0, woodColor = '#2e1c11' }: { at: [number, number]; rotationY?: number; woodColor?: string }) {
  const wood = stdMat({ color: woodColor, roughness: 0.5 });
  const gold = stdMat({ color: '#c9a227', roughness: 0.25, metalness: 0.9 });
  const shelves = [0.9, 1.4, 1.9];
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 1.4, 0]} geometry={boxGeo(1.6, 1.6, 0.05)} material={wood} />
      {shelves.map((sy, i) => (
        <group key={i}>
          <mesh position={[0, sy, 0.12]} geometry={boxGeo(1.5, 0.03, 0.22)} material={wood} />
          {[-0.5, 0, 0.5].map((x, j) => (
            <group key={j} position={[x, sy + 0.015, 0.12]}>
              <mesh position={[0, 0.06, 0]} geometry={cylGeo(0.04, 0.05, 0.12, 10)} material={gold} />
              <mesh position={[0, 0.19, 0]} geometry={sphereGeo(0.07, 12, 10)} material={gold} />
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ 灯具 */

interface PendantProps {
  at: [number, number];
  /** 灯具中心离地高度 */
  y: number;
}

/** 环形吊灯（现代简约） */
export function PendantRing({ at, y, radius = 0.55, color = '#fff3d6' }: PendantProps & { radius?: number; color?: string }) {
  const wire = stdMat({ color: '#2a2a2a', roughness: 0.4, metalness: 0.6 });
  return (
    <OcclusionGuard center={[at[0], FLOOR_Y + y, at[1]]} radius={radius + 0.35}>
      <group position={[at[0], FLOOR_Y + y, at[1]]}>
        <mesh rotation-x={Math.PI / 2} geometry={torusGeo(radius, 0.03)} material={glowMat(color)} />
        <mesh position={[0, 0.45, 0]} geometry={cylGeo(0.006, 0.006, 0.9, 6)} material={wire} />
        <mesh position={[radius * 0.7, 0.45, 0]} geometry={cylGeo(0.005, 0.005, 0.9, 6)} material={wire} />
        <mesh position={[-radius * 0.7, 0.45, 0]} geometry={cylGeo(0.005, 0.005, 0.9, 6)} material={wire} />
      </group>
    </OcclusionGuard>
  );
}

/** 长条吊灯（会所）：铜质灯架 + 三个灯罩 */
export function PendantBar({ at, y, length = 2.2, rotationY = 0, color = '#ffd9a0' }: PendantProps & { length?: number; rotationY?: number; color?: string }) {
  const brass = stdMat({ color: '#b08d57', roughness: 0.3, metalness: 0.85 });
  const shade = stdMat({ color: '#1f2a24', roughness: 0.5 });
  const shades = [-length / 2 + 0.2, 0, length / 2 - 0.2];
  return (
    <OcclusionGuard center={[at[0], FLOOR_Y + y, at[1]]} radius={length / 2 + 0.2}>
      <group position={[at[0], FLOOR_Y + y, at[1]]} rotation-y={rotationY}>
        <mesh geometry={boxGeo(length, 0.04, 0.05)} material={brass} />
        <mesh position={[-length / 2 + 0.25, 0.5, 0]} geometry={cylGeo(0.008, 0.008, 1.0, 6)} material={brass} />
        <mesh position={[length / 2 - 0.25, 0.5, 0]} geometry={cylGeo(0.008, 0.008, 1.0, 6)} material={brass} />
        {shades.map((x, i) => (
          <group key={i} position={[x, -0.14, 0]}>
            <mesh geometry={cylGeo(0.1, 0.2, 0.22, 16)} material={shade} />
            <mesh position={[0, -0.115, 0]} geometry={cylGeo(0.19, 0.19, 0.01, 16)} material={glowMat(color)} />
          </group>
        ))}
      </group>
    </OcclusionGuard>
  );
}

/** 吊顶线性灯带 */
export function LinearLight({ at, y, length = 2.4, rotationY = 0, color = '#fff6e6' }: PendantProps & { length?: number; rotationY?: number; color?: string }) {
  return (
    <mesh
      position={[at[0], FLOOR_Y + y, at[1]]}
      rotation-y={rotationY}
      geometry={boxGeo(length, 0.03, 0.09)}
      material={glowMat(color)}
    />
  );
}

/* ------------------------------------------------------------------ 赛事场馆 */

interface SeatsProps {
  /** 第一排第一个座位的中心位置 */
  origin: [number, number];
  rows: number;
  cols: number;
  spacingX?: number;
  spacingZ?: number;
  rotationY?: number;
  color?: string;
}

/** 观众席：实例化的座椅与靠背 */
export function SpectatorSeats({ origin, rows, cols, spacingX = 0.6, spacingZ = 0.85, rotationY = 0, color = '#1f3a5f' }: SeatsProps) {
  const seatGeo = boxGeo(0.5, 0.08, 0.46);
  const backGeo = boxGeo(0.5, 0.42, 0.06);
  const seatMat = stdMat({ color, roughness: 0.85 });
  const frameMat = stdMat({ color: '#23272e', roughness: 0.5, metalness: 0.5 });
  const seats = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const rise = r * 0.16;
        out.push(mat4((c - (cols - 1) / 2) * spacingX, 0.42 + rise, -r * spacingZ));
      }
    }
    return out;
  }, [rows, cols, spacingX, spacingZ]);
  const backs = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const rise = r * 0.16;
        out.push(mat4((c - (cols - 1) / 2) * spacingX, 0.68 + rise, -r * spacingZ - 0.22));
      }
    }
    return out;
  }, [rows, cols, spacingX, spacingZ]);
  const steps = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (let r = 0; r < rows; r++) {
      out.push(mat4(0, 0.08 + r * 0.16, -r * spacingZ));
    }
    return out;
  }, [rows, spacingZ]);

  return (
    <group position={[origin[0], FLOOR_Y, origin[1]]} rotation-y={rotationY}>
      <Instances geometry={seatGeo} material={seatMat} matrices={seats} />
      <Instances geometry={backGeo} material={seatMat} matrices={backs} />
      <Instances geometry={boxGeo(cols * spacingX + 0.4, 0.16, spacingZ)} material={frameMat} matrices={steps} />
    </group>
  );
}

/** 场地围挡：高度低于台面，不会遮挡球桌 */
export function BarrierBoard({ at, rotationY = 0, length = 3, color = '#16283f', capColor = '#c9a227' }: { at: [number, number]; rotationY?: number; length?: number; color?: string; capColor?: string }) {
  const board = stdMat({ color, roughness: 0.6 });
  const cap = stdMat({ color: capColor, roughness: 0.3, metalness: 0.7 });
  return (
    <group position={[at[0], FLOOR_Y, at[1]]} rotation-y={rotationY}>
      <mesh position={[0, 0.35, 0]} geometry={boxGeo(length, 0.7, 0.06)} material={board} />
      <mesh position={[0, 0.715, 0]} geometry={boxGeo(length, 0.03, 0.08)} material={cap} />
    </group>
  );
}

/** 顶部桁架 + 射灯（挡在相机与球桌之间时自动隐藏） */
export function Truss({ at, y, length = 10, rotationY = 0, lights = 6, color = '#eaf2ff' }: PendantProps & { length?: number; rotationY?: number; lights?: number; color?: string }) {
  const metal = stdMat({ color: '#3a4048', roughness: 0.4, metalness: 0.8 });
  const lampGeo = cylGeo(0.11, 0.16, 0.26, 12);
  const lampMatrices = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    for (let i = 0; i < lights; i++) {
      const x = -length / 2 + (length * (i + 0.5)) / lights;
      out.push(mat4(x, -0.2, 0));
    }
    return out;
  }, [length, lights]);
  const glowMatrices = useMemo(
    () => lampMatrices.map((m) => new THREE.Matrix4().makeTranslation(m.elements[12], m.elements[13] - 0.135, m.elements[14])),
    [lampMatrices],
  );
  const crossMatrices = useMemo(() => {
    const out: THREE.Matrix4[] = [];
    const n = Math.max(4, Math.round(length / 0.8));
    for (let i = 0; i <= n; i++) out.push(mat4(-length / 2 + (length * i) / n, 0, 0));
    return out;
  }, [length]);

  return (
    <OcclusionGuard center={[at[0], FLOOR_Y + y, at[1]]} radius={2}>
      <group position={[at[0], FLOOR_Y + y, at[1]]} rotation-y={rotationY}>
        <mesh position={[0, 0.14, 0.14]} geometry={boxGeo(length, 0.05, 0.05)} material={metal} />
        <mesh position={[0, 0.14, -0.14]} geometry={boxGeo(length, 0.05, 0.05)} material={metal} />
        <mesh position={[0, -0.06, 0]} geometry={boxGeo(length, 0.05, 0.05)} material={metal} />
        <Instances geometry={boxGeo(0.04, 0.26, 0.32)} material={metal} matrices={crossMatrices} />
        <Instances geometry={lampGeo} material={metal} matrices={lampMatrices} />
        <Instances geometry={cylGeo(0.14, 0.14, 0.01, 12)} material={glowMat(color)} matrices={glowMatrices} />
      </group>
    </OcclusionGuard>
  );
}
