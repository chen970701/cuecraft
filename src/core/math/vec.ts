export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

export const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);

export const normalize = (a: Vec3): Vec3 => {
  const len = length(a);
  if (len < 1e-12) return { x: 0, y: 0, z: 0 };
  return { x: a.x / len, y: a.y / len, z: a.z / len };
};

export const identityQuat = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 });

/**
 * 用世界坐标系角速度 w 积分四元数（仅用于渲染朝向，不参与任何物理判定）。
 * q̇ = 1/2 · (w ⊗ q)
 */
export function integrateQuat(q: Quat, w: Vec3, dt: number): Quat {
  const hx = w.x * dt * 0.5;
  const hy = w.y * dt * 0.5;
  const hz = w.z * dt * 0.5;
  const dx = hx * q.w + hy * q.z - hz * q.y;
  const dy = hy * q.w + hz * q.x - hx * q.z;
  const dz = hz * q.w + hx * q.y - hy * q.x;
  const dw = -(hx * q.x + hy * q.y + hz * q.z);
  const nx = q.x + dx;
  const ny = q.y + dy;
  const nz = q.z + dz;
  const nw = q.w + dw;
  const norm = Math.hypot(nx, ny, nz, nw) || 1;
  return { x: nx / norm, y: ny / norm, z: nz / norm, w: nw / norm };
}
