import * as THREE from 'three';
import type { Pocket, RailSegment, TableGeometry } from '../../core/physics';

/**
 * 球桌几何（纯视觉，不参与任何物理计算）。
 *
 * 严格约束：所有与碰撞相关的边界都直接取自物理规格——
 * - 库边鼻线 = 物理库边线段（位置、长度、朝向完全一致）；
 * - 鼻线高度 = 球心高度 + 物理库边接触高度（cushionContactHeight）；
 * - 台呢开孔 = 物理落袋判定圆（圆心与半径完全一致）；
 * - 袋口斜切（facing）从鼻线端点向后收，绝不侵入球可能到达的区域。
 */

export const CUSHION_DEPTH = 0.05;
/** 木框宽度（库边后沿到球桌外沿） */
export const RAIL_WIDTH = 0.13;
/** 木框顶面高度（相对台呢） */
export const RAIL_TOP_Y = 0.05;
/** 台身裙边高度 */
export const APRON_HEIGHT = 0.2;
/** 木框倒角 */
const BEVEL = 0.004;
/**
 * 袋口在木框上的让位圆弧半径。
 * 取「库深 × √2」= 落袋圆心到木框内转角的距离，这样相邻两条木框的让位圆弧
 * 恰好在转角处相接，袋口背面形成一段连续圆弧（真实球袋的半圆袋背）。
 */
const NOTCH_RADIUS = CUSHION_DEPTH * Math.SQRT2;
/** 袋口内衬（皮革 / 橡胶）比木框让位略靠内 0.8mm，包住木框切口 */
const LINER_RADIUS = NOTCH_RADIUS - 0.0008;
/** 袋口内衬的宽度 */
const LINER_WIDTH = 0.012;

const UP = new THREE.Vector3(0, 1, 0);

/* ------------------------------------------------------------------ 台呢 */

/** 台呢平面：矩形 + 六个落袋圆孔（圆心与半径取自物理规格） */
export function buildFeltGeometry(t: TableGeometry): THREE.BufferGeometry {
  const halfL = t.halfLength + CUSHION_DEPTH;
  const halfW = t.halfWidth + CUSHION_DEPTH;
  const shape = new THREE.Shape();
  shape.moveTo(-halfL, -halfW);
  shape.lineTo(halfL, -halfW);
  shape.lineTo(halfL, halfW);
  shape.lineTo(-halfL, halfW);
  shape.closePath();
  for (const p of t.pockets) {
    const hole = new THREE.Path();
    hole.absarc(p.x, p.y, p.radius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const geo = new THREE.ShapeGeometry(shape, 48);
  // ShapeGeometry 的 UV 就是形状坐标，这里换算成 0..1 以便使用整台颜色图
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + halfL) / (2 * halfL), (pos.getY(i) + halfW) / (2 * halfW));
  }
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/* ------------------------------------------------------------------ 库边 */

/**
 * 库边截面（K-66 风格）：
 * d = 自鼻线向外的水平距离，y = 相对台呢的高度。
 * 鼻线位于球心以上 cushionContactHeight·R 处；鼻线下方内凹（undercut），
 * 上方斜向木框顶面——真实库边正是这种「鼻线接触」结构。
 */
export function cushionProfile(R: number, contactHeight: number): [number, number][] {
  const nose = R * (1 + contactHeight);
  return [
    [0, nose],
    [0.0035, nose + 0.0028],
    [CUSHION_DEPTH, RAIL_TOP_Y - 0.004],
    [CUSHION_DEPTH, 0],
    [0.018, 0],
  ];
}

/** 端部斜切量：角袋端更大，中袋端更小（都只向后收，不侵入球路） */
function facingSlant(kind: 'corner' | 'side'): number {
  return kind === 'corner' ? 0.55 : 0.3;
}

function nearestPocketKind(t: TableGeometry, x: number, y: number): 'corner' | 'side' {
  let best: Pocket = t.pockets[0];
  let bestD = Number.POSITIVE_INFINITY;
  for (const p of t.pockets) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best.kind;
}

/**
 * 一段库边：把截面沿物理库边线段挤出，两端按袋口斜切。
 * 鼻线端点严格等于物理库边端点。
 */
export function buildCushionGeometry(
  rail: RailSegment,
  t: TableGeometry,
  R: number,
  contactHeight: number,
): THREE.BufferGeometry {
  const profile = cushionProfile(R, contactHeight);
  const len = Math.hypot(rail.bx - rail.ax, rail.by - rail.ay);
  const along = new THREE.Vector3(rail.bx - rail.ax, 0, -(rail.by - rail.ay)).normalize();
  const out = new THREE.Vector3(-rail.nx, 0, rail.ny);
  const origin = new THREE.Vector3(rail.ax, 0, -rail.ay);
  const slantA = facingSlant(nearestPocketKind(t, rail.ax, rail.ay));
  const slantB = facingSlant(nearestPocketKind(t, rail.bx, rail.by));

  const point = (station: number, j: number): THREE.Vector3 => {
    const [d, y] = profile[j];
    const axial = station === 0 ? slantA * d : len - slantB * d;
    return origin.clone().addScaledVector(along, axial).addScaledVector(out, d).addScaledVector(UP, y);
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const perimeter: number[] = [0];
  for (let j = 1; j <= profile.length; j++) {
    const a = profile[j - 1];
    const b = profile[j % profile.length];
    perimeter.push(perimeter[j - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }

  const pushTri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
  ): void => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  const centroid = new THREE.Vector3();
  for (let j = 0; j < profile.length; j++) centroid.add(point(0, j));
  centroid.multiplyScalar(1 / profile.length);

  // 侧面：每条截面边一条四边形（平面着色，棱线清晰）
  for (let j = 0; j < profile.length; j++) {
    const j2 = (j + 1) % profile.length;
    const p00 = point(0, j);
    const p01 = point(0, j2);
    const p10 = point(1, j);
    const p11 = point(1, j2);
    const u0 = 0;
    const u1 = len;
    const v0 = perimeter[j];
    const v1 = perimeter[j + 1];
    const mid = p00.clone().add(p01).add(p10).add(p11).multiplyScalar(0.25);
    const n = new THREE.Vector3().subVectors(p01, p00).cross(new THREE.Vector3().subVectors(p10, p00));
    if (n.dot(mid.sub(centroid)) >= 0) {
      pushTri(p00, p01, p11, [u0, v0], [u0, v1], [u1, v1]);
      pushTri(p00, p11, p10, [u0, v0], [u1, v1], [u1, v0]);
    } else {
      pushTri(p00, p11, p01, [u0, v0], [u1, v1], [u0, v1]);
      pushTri(p00, p10, p11, [u0, v0], [u1, v0], [u1, v1]);
    }
  }

  // 端面：以截面重心为顶点的扇形
  for (const station of [0, 1]) {
    const c = new THREE.Vector3();
    for (let j = 0; j < profile.length; j++) c.add(point(station, j));
    c.multiplyScalar(1 / profile.length);
    const dir = station === 0 ? along.clone().negate() : along.clone();
    const uvOf = (p: THREE.Vector3): [number, number] => [p.x + p.z, p.y];
    for (let j = 0; j < profile.length; j++) {
      const a = point(station, j);
      const b = point(station, (j + 1) % profile.length);
      const n = new THREE.Vector3().subVectors(a, c).cross(new THREE.Vector3().subVectors(b, c));
      if (n.dot(dir) >= 0) pushTri(c, a, b, uvOf(c), uvOf(a), uvOf(b));
      else pushTri(c, b, a, uvOf(c), uvOf(b), uvOf(a));
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ 木框 */

interface Notch {
  cx: number;
  cy: number;
  r: number;
}

/** 一条木框：矩形 + 内沿上的袋口让位圆弧；沿长度方向居中，Y=0 为内沿 */
function railShape(halfLen: number, width: number, notches: Notch[]): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-halfLen, width);
  shape.lineTo(halfLen, width);
  shape.lineTo(halfLen, 0);
  const sorted = [...notches].sort((a, b) => b.cx - a.cx);
  for (const n of sorted) {
    const dx = Math.sqrt(n.r * n.r - n.cy * n.cy);
    shape.lineTo(n.cx + dx, 0);
    shape.absarc(n.cx, n.cy, n.r, Math.atan2(-n.cy, dx), Math.atan2(-n.cy, -dx), false);
  }
  shape.lineTo(-halfLen, 0);
  shape.closePath();
  return shape;
}

function extrudeFlat(shape: THREE.Shape, height: number, bevel: number, curveSegments = 20): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0005, height - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    // 让外轮廓保持在形状本身，只在上下棱边做倒角（不向外扩张，避免侵入库边区域）
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments,
  });
  geo.translate(0, 0, bevel);
  return geo;
}

/**
 * 木框：四条分块（长库通长、短库夹在长库之间），各自沿长度方向走木纹，
 * 转角处由金属角件覆盖接缝——与真实球桌的构造一致。
 * 形状在物理坐标 (x, y) 中构造，Z 为高度。
 */
export function buildFrameGeometries(t: TableGeometry): THREE.BufferGeometry[] {
  const cd = CUSHION_DEPTH;
  const outerX = t.halfLength + cd + RAIL_WIDTH;
  const innerZ = t.halfWidth + cd;
  const pieces: THREE.BufferGeometry[] = [];

  const build = (origin: THREE.Vector3, along: THREE.Vector3, halfLen: number): void => {
    const across = new THREE.Vector3().crossVectors(UP, along).normalize();
    const notches: Notch[] = [];
    for (const p of t.pockets) {
      const rel = new THREE.Vector3(p.x, 0, -p.y).sub(origin);
      const cx = rel.dot(along);
      const cy = rel.dot(across);
      if (Math.abs(cy) >= NOTCH_RADIUS) continue;
      if (Math.abs(cx) - NOTCH_RADIUS > halfLen) continue;
      notches.push({ cx, cy, r: NOTCH_RADIUS });
    }
    const geo = extrudeFlat(railShape(halfLen, RAIL_WIDTH, notches), RAIL_TOP_Y, BEVEL);
    const m = new THREE.Matrix4().makeBasis(along, across, UP).setPosition(origin);
    geo.applyMatrix4(m);
    pieces.push(geo);
  };

  build(new THREE.Vector3(0, 0, -innerZ), new THREE.Vector3(1, 0, 0), outerX);
  build(new THREE.Vector3(0, 0, innerZ), new THREE.Vector3(-1, 0, 0), outerX);
  build(new THREE.Vector3(t.halfLength + cd, 0, 0), new THREE.Vector3(0, 0, 1), innerZ);
  build(new THREE.Vector3(-(t.halfLength + cd), 0, 0), new THREE.Vector3(0, 0, -1), innerZ);
  return pieces;
}

/* ------------------------------------------------------------------ 金属件 */

/** 采样圆弧上的点（角度从 a0 到 a1，线性插值） */
function arcPoints(cx: number, cy: number, r: number, a0: number, a1: number, n = 20): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  return pts;
}

/**
 * 金属角件 / 中袋件：覆盖木框转角与中袋位置（真实球桌的金属包角）。
 * 形状在物理坐标 (x, y) 中构造；镜像由 ExtrudeGeometry 的自动绕序修正处理。
 */
export function buildCastingGeometries(t: TableGeometry): THREE.BufferGeometry[] {
  const cd = CUSHION_DEPTH;
  const outerX = t.halfLength + cd + RAIL_WIDTH;
  const outerZ = t.halfWidth + cd + RAIL_WIDTH;
  const innerX = t.halfLength + cd;
  const innerZ = t.halfWidth + cd;
  const rO = 0.03;
  const height = 0.004;
  /** 金属件四周留出的木边宽度（让金属件看起来是嵌在木框上的配件） */
  const margin = 0.012;
  /** 金属件内沿让开袋口内衬的圆弧半径 */
  const rP = LINER_RADIUS + LINER_WIDTH + 0.002;
  const out: THREE.BufferGeometry[] = [];

  for (const p of t.pockets) {
    const pts: THREE.Vector2[] = [];
    if (p.kind === 'corner') {
      const sx = Math.sign(p.x);
      const sy = Math.sign(p.y);
      const hl = t.halfLength;
      const hw = t.halfWidth;
      const dz = Math.sqrt(rP * rP - cd * cd);
      pts.push(new THREE.Vector2(hl + dz, innerZ));
      pts.push(new THREE.Vector2(outerX - margin, innerZ));
      pts.push(...arcPoints(outerX - margin - rO, outerZ - margin - rO, rO, 0, Math.PI / 2, 10));
      pts.push(new THREE.Vector2(innerX, outerZ - margin));
      pts.push(...arcPoints(hl, hw, rP, Math.atan2(dz, cd), Math.atan2(cd, dz), 16));
      for (const q of pts) q.set(sx * q.x, sy * q.y);
    } else {
      const sy = Math.sign(p.y);
      const half = 0.085;
      const cy = innerZ - Math.abs(p.y);
      const dx = Math.sqrt(rP * rP - cy * cy);
      const a1 = Math.atan2(cy, dx);
      pts.push(new THREE.Vector2(-half, outerZ - margin));
      pts.push(new THREE.Vector2(half, outerZ - margin));
      pts.push(new THREE.Vector2(half, innerZ));
      pts.push(...arcPoints(0, Math.abs(p.y), rP, a1, Math.PI - a1, 24));
      pts.push(new THREE.Vector2(-half, innerZ));
      for (const q of pts) q.set(q.x, sy * q.y);
    }
    const shape = new THREE.Shape(pts);
    const geo = extrudeFlat(shape, height, 0.002, 12);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, RAIL_TOP_Y, 0);
    out.push(geo);
  }
  return out;
}

/**
 * 袋口内衬：包住木框让位圆弧的皮革 / 橡胶弧形挡板，
 * 从台呢高度一直立到木框顶面之上，形成袋口背面的实体结构。
 * 圆弧范围与木框让位弧完全一致（角袋为朝外的半圆，中袋为对称的一段弧）。
 */
export function buildPocketLinerGeometries(t: TableGeometry): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const height = RAIL_TOP_Y + 0.003;
  for (const p of t.pockets) {
    const sx = Math.sign(p.x);
    const sy = Math.sign(p.y);
    // 袋口朝向（背离台面中心的方向）
    const outAngle = p.kind === 'corner' ? Math.atan2(sy, sx) : Math.atan2(sy, 0);
    let halfSpan = Math.PI / 2;
    if (p.kind === 'side') {
      const cy = CUSHION_DEPTH - 0.01;
      const dx = Math.sqrt(NOTCH_RADIUS * NOTCH_RADIUS - cy * cy);
      halfSpan = Math.PI / 2 - Math.atan2(cy, dx);
    }
    const start = outAngle - halfSpan;
    const end = outAngle + halfSpan;
    const outer = arcPoints(p.x, p.y, LINER_RADIUS + LINER_WIDTH, start, end, 28);
    const inner = arcPoints(p.x, p.y, LINER_RADIUS, end, start, 28);
    const shape = new THREE.Shape([...outer, ...inner]);
    const geo = extrudeFlat(shape, height, 0.0015, 8);
    geo.rotateX(-Math.PI / 2);
    out.push(geo);
  }
  return out;
}

/** 金属件上的铆钉位置（世界坐标，顶面高度） */
export function rivetPositions(t: TableGeometry): THREE.Vector3[] {
  const cd = CUSHION_DEPTH;
  const outerX = t.halfLength + cd + RAIL_WIDTH;
  const outerZ = t.halfWidth + cd + RAIL_WIDTH;
  const y = RAIL_TOP_Y + 0.004;
  const pts: THREE.Vector3[] = [];
  for (const p of t.pockets) {
    if (p.kind === 'corner') {
      const sx = Math.sign(p.x);
      const sz = Math.sign(p.y);
      pts.push(new THREE.Vector3(sx * (outerX - 0.03), y, -sz * (outerZ - 0.03)));
      pts.push(new THREE.Vector3(sx * (outerX - 0.03), y, -sz * (p.y + cd + 0.035)));
      pts.push(new THREE.Vector3(sx * (p.x + cd + 0.035), y, -sz * (outerZ - 0.03)));
    } else {
      const sz = Math.sign(p.y);
      for (const x of [-0.068, 0.068]) {
        pts.push(new THREE.Vector3(x, y, -sz * (outerZ - 0.03)));
      }
    }
  }
  return pts;
}

/** 木框上的固定螺栓位置（世界坐标） */
export function boltPositions(t: TableGeometry): THREE.Vector3[] {
  const cd = CUSHION_DEPTH;
  const mid = cd + RAIL_WIDTH / 2;
  const y = RAIL_TOP_Y;
  const pts: THREE.Vector3[] = [];
  for (const x of [-t.halfLength * 0.62, -t.halfLength * 0.3, t.halfLength * 0.3, t.halfLength * 0.62]) {
    pts.push(new THREE.Vector3(x, y, -(t.halfWidth + mid)));
    pts.push(new THREE.Vector3(x, y, t.halfWidth + mid));
  }
  for (const z of [-t.halfWidth * 0.45, t.halfWidth * 0.45]) {
    pts.push(new THREE.Vector3(t.halfLength + mid, y, z));
    pts.push(new THREE.Vector3(-(t.halfLength + mid), y, z));
  }
  return pts;
}

/* ------------------------------------------------------------------ 袋口 */

/** 袋井深度（真实球袋的深度量级） */
export const WELL_DEPTH = 0.13;

/** 袋井：与落袋判定圆同径的圆筒（内壁可见）+ 井底 */
export function buildPocketWell(p: Pocket): { wall: THREE.BufferGeometry; bottom: THREE.BufferGeometry } {
  const wall = new THREE.CylinderGeometry(p.radius, p.radius * 0.94, WELL_DEPTH, 40, 1, true);
  wall.translate(p.x, -WELL_DEPTH / 2, -p.y);
  const bottom = new THREE.CircleGeometry(p.radius * 0.94, 40);
  bottom.rotateX(-Math.PI / 2);
  bottom.translate(p.x, -WELL_DEPTH, -p.y);
  return { wall, bottom };
}

/**
 * 袋口喉部：落袋圆到木框让位圆弧之间的皮革台面。
 * 做成向落袋圆倾斜的环形斜面（外沿贴近台呢高度，内沿下沉到袋井口），
 * 这样袋口在木框一侧读起来是一个向内收的袋口斜坡，而不是一块平板。
 * 斜面内沿半径 = 物理落袋圆半径，不改变任何碰撞边界。
 */
export function buildPocketThroat(p: Pocket): THREE.BufferGeometry {
  const depth = 0.024;
  const ring = new THREE.LatheGeometry(
    [new THREE.Vector2(p.radius, -depth), new THREE.Vector2(NOTCH_RADIUS + 0.004, -0.0008)],
    56,
  );
  ring.translate(p.x, 0, -p.y);
  return ring;
}
