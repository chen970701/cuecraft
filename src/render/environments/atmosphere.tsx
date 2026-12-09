import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { registerTexture, unregisterTexture } from './perf';
import { planeGeo } from './shared';
import { FLOOR_Y } from './themes';

/**
 * 氛围元素：光斑（墙面 / 地面的灯光晕染）与家具落地阴影。
 *
 * 全部是「假光」——用极低成本的加色 / 压暗贴片模拟真实灯具在墙面上形成的光晕
 * 和家具与地面之间的接触暗部。这样既能让空间有明暗层次和氛围，
 * 又不需要增加真实光源数量（每多一盏带阴影的灯都会显著增加渲染开销）。
 */

let glowTex: THREE.CanvasTexture | null = null;

/** 径向渐变（中心亮、边缘透明），全场景共用一张 256 贴图 */
function softGlowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.62)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.06)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  glowTex = new THREE.CanvasTexture(canvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  registerTexture('atmosphere-glow', glowTex);
  return glowTex;
}

/** 释放共用的光斑贴图（仅测试清理 / 热更新时使用） */
export function disposeAtmosphere(): void {
  if (glowTex) {
    unregisterTexture(glowTex);
    glowTex = null;
  }
}

interface WashProps {
  /** 中心位置（世界坐标，y 为离地高度） */
  at: [number, number, number];
  /** 朝向：0 朝 +z，PI 朝 -z，PI/2 朝 +x，-PI/2 朝 -x；传 'floor' 表示平铺在地面 */
  facing: number | 'floor';
  w: number;
  h?: number;
  color?: string;
  opacity?: number;
}

/** 灯光在墙面 / 地面上的晕染光斑（加色混合） */
export function LightWash({ at, facing, w, h = w, color = '#ffd9a0', opacity = 0.35 }: WashProps) {
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: softGlowTexture(),
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [color, opacity],
  );
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );
  const rotation: [number, number, number] = facing === 'floor' ? [-Math.PI / 2, 0, 0] : [0, facing, 0];
  return <mesh position={at} rotation={rotation} geometry={planeGeo(w, h)} material={material} renderOrder={2} />;
}

interface ShadowProps {
  at: [number, number];
  w: number;
  d: number;
  opacity?: number;
  rotationY?: number;
  /** 贴片高度：默认贴在地面上；放在家具组内部时传局部高度 */
  y?: number;
}

/** 家具与地面之间的接触暗部（让家具「落地」，不再像悬浮的方块） */
export function FloorShadow({ at, w, d, opacity = 0.55, rotationY = 0, y = FLOOR_Y + 0.004 }: ShadowProps) {
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: softGlowTexture(),
        color: '#000000',
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
      }),
    [opacity],
  );
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );
  return (
    <mesh
      position={[at[0], y, at[1]]}
      rotation={[-Math.PI / 2, 0, rotationY]}
      geometry={planeGeo(w, d)}
      material={material}
      renderOrder={1}
    />
  );
}
