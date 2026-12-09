import * as THREE from 'three';
import {
  Armchair,
  BarCounter,
  BarShelf,
  CoffeeTable,
  CueRack,
  LinearLight,
  PendantBar,
  Plant,
  Rug,
  Sconce,
  Sofa,
  Stool,
  TrophyShelf,
  WallPanel,
} from './furniture';
import { RoomShell } from './Room';
import {
  buildShellMaterials,
  EAST,
  makeCarpetTexture,
  makeCeilingTexture,
  makePosterTexture,
  makeWoodPanelTexture,
  NORTH,
  SOUTH,
  useRoomResources,
  WEST,
} from './roomResources';
import type { EnvironmentTheme } from './types';

/**
 * 高级私人会所：
 * 胡桃木护墙板、酒红地毯、深色吊顶；北侧是吧台与酒架，西侧是皮沙发会客区，
 * 东侧是单椅与油画，南侧是装饰画与壁灯。灯光偏暖、整体压暗，突出球桌。
 */
export function ClubRoom({ theme }: { theme: EnvironmentTheme }) {
  const { halfLength: hl, halfWidth: hw, height } = theme.room;
  const res = useRoomResources(() => {
    const floor = makeCarpetTexture('club-carpet', '#4a1f24', '#53232a', [hl * 1.6, hw * 1.6]);
    const wall = makeWoodPanelTexture('club-panel', '#3d2616', [4, 1]);
    const ceiling = makeCeilingTexture('club-ceiling', '#1d1613', '#2e241d', [4, 3]);
    const posterA = makePosterTexture('club-poster-a', 1);
    const posterB = makePosterTexture('club-poster-b', 0);
    return {
      materials: {
        ...buildShellMaterials(theme, floor, wall, ceiling, {
          floorRoughness: 0.96,
          wallRoughness: 0.5,
          wallMetalness: 0.05,
        }),
        posterA: new THREE.MeshStandardMaterial({ map: posterA, roughness: 0.7 }),
        posterB: new THREE.MeshStandardMaterial({ map: posterB, roughness: 0.7 }),
      },
      textures: [floor, wall, ceiling, posterA, posterB],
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
        baseboard="#1a0f08"
      />

      {/* 球桌下方的地毯 */}
      <Rug at={[0, 0]} w={4.6} d={3.4} color="#2a1215" />

      {/* 北侧吧台 */}
      <BarCounter at={[0, -3.75]} rotationY={NORTH} length={3.4} />
      <BarShelf at={[0, -hw + 0.08]} rotationY={NORTH} length={3.2} />
      <Stool at={[-1.0, -3.0]} />
      <Stool at={[0, -3.0]} />
      <Stool at={[1.0, -3.0]} />
      <Sconce at={[-2.6, -hw + 0.03]} y={2.0} rotationY={NORTH} />
      <Sconce at={[2.6, -hw + 0.03]} y={2.0} rotationY={NORTH} />
      <PendantBar at={[0, -3.4]} y={2.95} length={2.6} />

      {/* 西侧会客区 */}
      <Sofa at={[-hl + 0.75, 0]} rotationY={WEST} width={2.4} color="#3b2418" legColor="#120a06" />
      <CoffeeTable at={[-hl + 1.75, 0]} w={1.0} d={0.55} topColor="#1b1b1d" legColor="#8a6a3a" />
      <TrophyShelf at={[-hl + 0.1, -2.7]} rotationY={WEST} />
      <PendantBar at={[-hl + 1.5, 0]} y={2.85} length={2.0} rotationY={Math.PI / 2} />

      {/* 东侧 */}
      <Armchair at={[hl - 0.75, -1.1]} rotationY={EAST} color="#3b2418" />
      <Armchair at={[hl - 0.75, 1.1]} rotationY={EAST} color="#3b2418" />
      <WallPanel at={[hl - 0.03, 0]} y={1.8} rotationY={EAST} w={1.5} h={0.75} material={res.materials.posterA} frameColor="#b08d57" />
      <CueRack at={[hl - 0.28, 3.2]} rotationY={EAST} color="#2e1c11" />
      <Plant at={[hl - 0.6, hw - 0.6]} potColor="#1d1d1f" scale={0.9} />

      {/* 南墙 */}
      <WallPanel at={[-2.2, hw - 0.03]} y={1.8} rotationY={SOUTH} w={1.4} h={0.7} material={res.materials.posterB} frameColor="#b08d57" />
      <WallPanel at={[2.2, hw - 0.03]} y={1.8} rotationY={SOUTH} w={1.4} h={0.7} material={res.materials.posterA} frameColor="#b08d57" />
      <Sconce at={[0, hw - 0.03]} y={2.0} rotationY={SOUTH} />

      {/* 吊顶暖色灯带 */}
      <LinearLight at={[0, -1.0]} y={lightY} length={2.6} color="#ffcf99" />
      <LinearLight at={[0, 1.0]} y={lightY} length={2.6} color="#ffcf99" />
    </group>
  );
}
