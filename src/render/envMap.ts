import { useSyncExternalStore } from 'react';
import type * as THREE from 'three';

/**
 * 全局环境反射贴图（PMREM）的发布 / 订阅。
 *
 * three.js r163 起：材质没有自己的 envMap 时，envMapIntensity 会被
 * scene.environmentIntensity 覆盖——也就是说材质上写的强度根本不生效。
 * 球桌的金属件、台呢、袋井内壁需要各自不同的反射强度（金属要亮、绒面要哑、袋井要黑），
 * 所以这些材质必须显式持有 envMap，这里负责把贴图传给它们。
 */

let texture: THREE.Texture | null = null;
const listeners = new Set<() => void>();

export function setEnvTexture(tex: THREE.Texture | null): void {
  texture = tex;
  for (const l of listeners) l();
}

export function getEnvTexture(): THREE.Texture | null {
  return texture;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 当前环境反射贴图（未就绪时为 null，材质会退回使用 scene.environment） */
export function useEnvTexture(): THREE.Texture | null {
  return useSyncExternalStore(subscribe, getEnvTexture, () => null);
}
