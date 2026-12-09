import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { unregisterTexture } from './perf';
import {
  makeCarpetTexture,
  makeCeilingTexture,
  makeFabricTexture,
  makePlasterTexture,
  makePosterTexture,
  makeScreenTexture,
  makeWoodFloorTexture,
  makeWoodPanelTexture,
  makeWindowTexture,
} from './textures';
import type { EnvironmentTheme } from './types';

/** 墙面朝向：0 朝 +z（北墙），PI 朝 -z（南墙），PI/2 朝 +x（西墙），-PI/2 朝 -x（东墙） */
export const NORTH = 0;
export const SOUTH = Math.PI;
export const WEST = Math.PI / 2;
export const EAST = -Math.PI / 2;

interface RoomResources {
  materials: Record<string, THREE.Material>;
  textures: THREE.Texture[];
}

/**
 * 创建一个环境所需的贴图与材质，并在卸载时释放。
 * 环境切换时房间组件整体卸载，因此这里用「挂载时创建一次」即可。
 */
export function useRoomResources(build: () => RoomResources): RoomResources {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const res = useMemo(build, []);
  useEffect(
    () => () => {
      for (const t of res.textures) unregisterTexture(t);
      for (const m of Object.values(res.materials)) m.dispose();
    },
    [res],
  );
  return res;
}

export function buildShellMaterials(
  theme: EnvironmentTheme,
  floor: THREE.Texture,
  wall: THREE.Texture,
  ceiling: THREE.Texture,
  opts: { floorRoughness?: number; wallRoughness?: number; wallMetalness?: number } = {},
): Record<string, THREE.Material> {
  void theme;
  return {
    floor: new THREE.MeshStandardMaterial({
      map: floor,
      roughness: opts.floorRoughness ?? 0.6,
      metalness: 0,
    }),
    wall: new THREE.MeshStandardMaterial({
      map: wall,
      roughness: opts.wallRoughness ?? 0.92,
      metalness: opts.wallMetalness ?? 0,
    }),
    ceiling: new THREE.MeshStandardMaterial({ map: ceiling, roughness: 1 }),
  };
}

export {
  makeCarpetTexture,
  makeCeilingTexture,
  makeFabricTexture,
  makePlasterTexture,
  makePosterTexture,
  makeScreenTexture,
  makeWoodFloorTexture,
  makeWoodPanelTexture,
  makeWindowTexture,
};
