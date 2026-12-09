import * as THREE from 'three';
import { LightWash } from './atmosphere';
import {
  Armchair,
  CoffeeTable,
  CueRack,
  FloorLamp,
  LinearLight,
  MediaConsole,
  PendantRing,
  Plant,
  Rug,
  Sofa,
  WallPanel,
  Window,
} from './furniture';
import { RoomShell } from './Room';
import {
  buildShellMaterials,
  EAST,
  makeCeilingTexture,
  makePlasterTexture,
  makePosterTexture,
  makeScreenTexture,
  makeWindowTexture,
  makeWoodFloorTexture,
  SOUTH,
  useRoomResources,
  WEST,
} from './roomResources';
import type { EnvironmentTheme } from './types';

/**
 * 现代简约台球室：
 * 浅色橡木地板、白墙、格栅吊顶；北侧是会客区（沙发 + 茶几 + 电视），
 * 东西两侧是装饰画、球杆架与单椅，南侧留白。所有家具靠墙摆放，不进入球桌周围。
 */
export function ModernRoom({ theme }: { theme: EnvironmentTheme }) {
  const { halfLength: hl, halfWidth: hw, height } = theme.room;
  const res = useRoomResources(() => {
    const floor = makeWoodFloorTexture('modern-floor', '#b98d5f', [hl * 1.2, hw * 1.2]);
    const wall = makePlasterTexture('modern-wall', '#e8e5df', [5, 2]);
    const ceiling = makeCeilingTexture('modern-ceiling', '#f3f2ef', '#d9d7d2', [6, 4]);
    const tv = makeScreenTexture('modern-tv', 'tv');
    const posterA = makePosterTexture('modern-poster-a', 0);
    const posterB = makePosterTexture('modern-poster-b', 2);
    const dusk = makeWindowTexture('modern-window');
    return {
      materials: {
        ...buildShellMaterials(theme, floor, wall, ceiling, { floorRoughness: 0.5 }),
        tv: new THREE.MeshBasicMaterial({ map: tv }),
        posterA: new THREE.MeshStandardMaterial({ map: posterA, roughness: 0.85 }),
        posterB: new THREE.MeshStandardMaterial({ map: posterB, roughness: 0.85 }),
        window: new THREE.MeshBasicMaterial({ map: dusk, toneMapped: false }),
      },
      textures: [floor, wall, ceiling, tv, posterA, posterB, dusk],
    };
  });

  const lightY = height - 0.03;

  return (
    <group>
      <RoomShell
        theme={theme}
        floorMaterial={res.materials.floor}
        wallMaterial={res.materials.wall}
        ceilingMaterial={res.materials.ceiling}
        baseboard="#d5d2cc"
      />

      {/* 北侧会客区 */}
      <WallPanel at={[0, -hw + 0.03]} y={1.55} w={1.7} h={0.95} material={res.materials.tv} frameColor="#15171a" />
      <MediaConsole at={[0, -hw + 0.3]} color="#2f333a" />
      <Sofa at={[0, -2.75]} rotationY={SOUTH} width={2.6} color="#4a5560" />
      <CoffeeTable at={[0, -3.6]} topColor="#2c2f36" />
      <Rug at={[0, -3.3]} w={3.6} d={2.4} color="#39424d" />
      <PendantRing at={[-0.85, -3.3]} y={2.9} />
      <PendantRing at={[0.85, -3.3]} y={2.9} />

      {/* 西墙：装饰画 + 球杆架 + 绿植 */}
      <WallPanel at={[-hl + 0.03, -1.4]} y={1.75} rotationY={WEST} w={1.4} h={0.7} material={res.materials.posterA} frameColor="#f5f5f5" />
      <WallPanel at={[-hl + 0.03, 1.4]} y={1.75} rotationY={WEST} w={1.4} h={0.7} material={res.materials.posterB} frameColor="#f5f5f5" />
      <CueRack at={[-hl + 0.28, 3.3]} rotationY={WEST} color="#8a6a4a" />
      <Plant at={[-hl + 0.6, -hw + 0.6]} />
      <Plant at={[-hl + 0.6, hw - 0.6]} scale={0.85} />

      {/* 东侧：两把单椅 + 小几 + 球杆架 */}
      <Armchair at={[hl - 0.95, 0.9]} rotationY={EAST} color="#4a5560" />
      <Armchair at={[hl - 0.95, 2.2]} rotationY={EAST} color="#4a5560" />
      <CoffeeTable at={[hl - 1.0, 1.55]} w={0.5} d={0.5} topColor="#2c2f36" />
      <CueRack at={[hl - 0.28, -3.3]} rotationY={EAST} color="#8a6a4a" />
      <Plant at={[hl - 0.6, -hw + 0.6]} scale={0.9} />

      {/* 南墙：落地窗（暮色）与装饰画 */}
      <Window at={[0, hw - 0.04]} y={1.55} rotationY={SOUTH} w={2.6} h={1.9} material={res.materials.window} />
      <WallPanel at={[-3.4, hw - 0.03]} y={1.75} rotationY={SOUTH} w={1.3} h={0.8} material={res.materials.posterA} frameColor="#f5f5f5" />
      <WallPanel at={[3.4, hw - 0.03]} y={1.75} rotationY={SOUTH} w={1.3} h={0.8} material={res.materials.posterB} frameColor="#f5f5f5" />
      {/* 窗外的冷色天光在地板上的反射 */}
      <LightWash at={[0, 0.012, hw - 1.5]} facing="floor" w={4.6} h={3.2} color="#8fa8d8" opacity={0.14} />

      {/* 落地灯（西侧会客区旁） */}
      <FloorLamp at={[-hl + 0.34, 0.1]} rotationY={WEST} />

      {/* 吊顶线性灯带（贴顶，永远在相机上方） */}
      <LinearLight at={[0, -1.2]} y={lightY} length={3.2} />
      <LinearLight at={[0, 1.2]} y={lightY} length={3.2} />
      <LinearLight at={[0, -3.3]} y={lightY} length={2.4} />
      <LinearLight at={[-hl * 0.55, 0]} y={lightY} length={2.4} rotationY={Math.PI / 2} />
      <LinearLight at={[hl * 0.55, 0]} y={lightY} length={2.4} rotationY={Math.PI / 2} />
    </group>
  );
}
