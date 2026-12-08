import type { Quat } from '../core/math/vec';

/**
 * 物理坐标（x, y 在台面平面，z 向上）→ Three.js 坐标（Y 向上）。
 * 该变换是绕 X 轴旋转 -90°：(x, y, z) → (x, z, -y)
 */
export const toThree = (x: number, y: number, height = 0): [number, number, number] => [
  x,
  height,
  -y,
];

/** 物理四元数 → Three.js 四元数（同一旋转在新坐标系下的表示） */
export function quatToThree(q: Quat): { x: number; y: number; z: number; w: number } {
  return { x: q.x, y: q.z, z: -q.y, w: q.w };
}

/** Three.js 坐标 → 物理坐标（台面平面） */
export const fromThree = (x: number, z: number): { x: number; y: number } => ({ x, y: -z });
