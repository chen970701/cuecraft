import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * 几何体与无贴图材质的模块级缓存。
 *
 * 环境切换时房间会卸载再挂载，但几何体和纯色材质可以跨环境复用，
 * 既避免重复上传 GPU 资源，也减少着色器程序数量。
 * 带贴图的材质不使用缓存（贴图会随环境卸载释放），由各环境组件自行创建与销毁。
 */

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

export function boxGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = `box:${w}:${h}:${d}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    geoCache.set(key, g);
  }
  return g;
}

export function cylGeo(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  segments = 16,
): THREE.BufferGeometry {
  const key = `cyl:${radiusTop}:${radiusBottom}:${height}:${segments}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
    geoCache.set(key, g);
  }
  return g;
}

export function sphereGeo(radius: number, widthSegments = 16, heightSegments = 12): THREE.BufferGeometry {
  const key = `sph:${radius}:${widthSegments}:${heightSegments}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
    geoCache.set(key, g);
  }
  return g;
}

export function planeGeo(w: number, h: number): THREE.BufferGeometry {
  const key = `plane:${w}:${h}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.PlaneGeometry(w, h);
    geoCache.set(key, g);
  }
  return g;
}

/**
 * 圆角长方体：沙发坐垫、扶手、柜体等软装家具用。
 * 直角盒子是「低多边形 / 塑料感」的主要来源，圆角 + 高光过渡才像真实家具。
 */
export function roundedBoxGeo(w: number, h: number, d: number, radius = 0.04, segments = 3): THREE.BufferGeometry {
  const r = Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const key = `rbox:${w}:${h}:${d}:${r}:${segments}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, segments, r);
    geoCache.set(key, g);
  }
  return g;
}

/** 叶片：压扁的椭球（绿植用） */
export function leafGeo(length: number, width: number): THREE.BufferGeometry {
  const key = `leaf:${length}:${width}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.SphereGeometry(0.5, 10, 8);
    g.scale(width, 0.012, length);
    // 叶柄端落在原点，叶尖朝 +z
    g.translate(0, 0, length * 0.5);
    geoCache.set(key, g);
  }
  return g;
}

export function torusGeo(radius: number, tube: number, radialSegments = 10, tubularSegments = 40): THREE.BufferGeometry {
  const key = `torus:${radius}:${tube}:${radialSegments}:${tubularSegments}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments);
    geoCache.set(key, g);
  }
  return g;
}

export interface StdMatOptions {
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

/** 标准材质（无贴图，走缓存） */
export function stdMat(o: StdMatOptions): THREE.MeshStandardMaterial {
  const key = `std:${o.color}:${o.roughness ?? 0.7}:${o.metalness ?? 0}:${o.emissive ?? ''}:${o.emissiveIntensity ?? 0}`;
  let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: o.color,
      roughness: o.roughness ?? 0.7,
      metalness: o.metalness ?? 0,
      emissive: o.emissive ? new THREE.Color(o.emissive) : new THREE.Color('#000000'),
      emissiveIntensity: o.emissiveIntensity ?? 0,
    });
    matCache.set(key, m);
  }
  return m;
}

/** 自发光材质（灯具、屏幕边框等），无光照计算，开销最小 */
export function glowMat(color: string): THREE.MeshBasicMaterial {
  const key = `glow:${color}`;
  let m = matCache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color });
    matCache.set(key, m);
  }
  return m;
}

/** 释放全部缓存（仅在热更新或测试清理时使用） */
export function disposeShared(): void {
  for (const g of geoCache.values()) g.dispose();
  for (const m of matCache.values()) m.dispose();
  geoCache.clear();
  matCache.clear();
}
