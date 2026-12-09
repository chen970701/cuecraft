import type * as THREE from 'three';

/** 渲染与资源指标快照（由 PerfProbe 每帧更新，供性能面板与自动化测试读取） */
export interface PerfSnapshot {
  environment: string;
  /** 平滑后的帧率 */
  fps: number;
  /** 平滑后的单帧耗时（毫秒） */
  frameMs: number;
  /** 最近一个采样窗口内最慢的一帧（毫秒） */
  worstFrameMs: number;
  /** 每帧 draw call 数量 */
  calls: number;
  /** 每帧三角形数量 */
  triangles: number;
  /** GPU 中的几何体数量 */
  geometries: number;
  /** GPU 中的纹理数量（three.js 统计） */
  textures: number;
  /** 着色器程序数量 */
  programs: number;
  /** 投射阴影的光源数量 */
  shadowLights: number;
  /** 投射阴影的物体数量（阴影通道的绘制量） */
  shadowCasters: number;
  /** 阴影贴图边长 */
  shadowMapSize: number;
  /** 当前渲染像素比 */
  pixelRatio: number;
  /** 自适应分辨率调整次数 */
  dprAdjustments: number;
  /** 累计渲染帧数 */
  frames: number;
}

export const perfStats: PerfSnapshot = {
  environment: '-',
  fps: 0,
  frameMs: 0,
  worstFrameMs: 0,
  calls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  programs: 0,
  shadowLights: 0,
  shadowCasters: 0,
  shadowMapSize: 0,
  pixelRatio: 1,
  dprAdjustments: 0,
  frames: 0,
};

interface TextureInfo {
  name: string;
  width: number;
  height: number;
  bytes: number;
}

const textureRegistry = new Map<THREE.Texture, TextureInfo>();

/** 估算一张纹理占用的显存（含 mipmap 约 1.33 倍） */
function estimateBytes(width: number, height: number, mipmaps: boolean): number {
  return Math.round(width * height * 4 * (mipmaps ? 1.333 : 1));
}

/** 登记纹理，便于统计显存占用；环境卸载时调用 unregisterTexture 释放 */
export function registerTexture(name: string, tex: THREE.Texture): void {
  const image = tex.image as { width?: number; height?: number } | undefined;
  const width = image?.width ?? 0;
  const height = image?.height ?? 0;
  textureRegistry.set(tex, {
    name,
    width,
    height,
    bytes: estimateBytes(width, height, tex.generateMipmaps),
  });
}

export function unregisterTexture(tex: THREE.Texture): void {
  textureRegistry.delete(tex);
  tex.dispose();
}

export function textureList(): TextureInfo[] {
  return [...textureRegistry.values()].sort((a, b) => b.bytes - a.bytes);
}

export function textureBytes(): number {
  let total = 0;
  for (const info of textureRegistry.values()) total += info.bytes;
  return total;
}

export function resetPerfStats(): void {
  perfStats.fps = 0;
  perfStats.frameMs = 0;
  perfStats.worstFrameMs = 0;
  perfStats.frames = 0;
}
