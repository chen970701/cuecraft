import * as THREE from 'three';
import {
  BarrierBoard,
  OcclusionGuard,
  PlayerChair,
  SpectatorSeats,
  Truss,
  WallPanel,
} from './furniture';
import { RoomShell } from './Room';
import {
  buildShellMaterials,
  EAST,
  makeCarpetTexture,
  makeCeilingTexture,
  makeFabricTexture,
  makePosterTexture,
  makeScreenTexture,
  NORTH,
  SOUTH,
  useRoomResources,
  WEST,
} from './roomResources';
import { FLOOR_Y } from './themes';
import type { EnvironmentTheme } from './types';

/**
 * 专业赛事场馆：
 * 高顶大厅、蓝色地毯、吸音软包墙面；南北两侧是观众席，球桌四周有围挡，
 * 上方是桁架射灯，北墙挂记分屏。观众席与桁架都带遮挡保护：
 * 相机一旦挡在它们与球桌之间（或贴到它们身上）就自动隐藏。
 */
export function VenueHall({ theme }: { theme: EnvironmentTheme }) {
  const { halfLength: hl, halfWidth: hw } = theme.room;
  const res = useRoomResources(() => {
    const floor = makeCarpetTexture('venue-carpet', '#1d2b3f', '#223247', [hl * 1.5, hw * 1.5]);
    const wall = makeFabricTexture('venue-wall', '#141d2c', [8, 2]);
    const ceiling = makeCeilingTexture('venue-ceiling', '#0e131b', '#1a2230', [8, 6]);
    const scoreboard = makeScreenTexture('venue-scoreboard', 'scoreboard');
    const bannerA = makePosterTexture('venue-banner-a', 2);
    const bannerB = makePosterTexture('venue-banner-b', 0);
    return {
      materials: {
        ...buildShellMaterials(theme, floor, wall, ceiling, { floorRoughness: 0.95 }),
        scoreboard: new THREE.MeshBasicMaterial({ map: scoreboard }),
        bannerA: new THREE.MeshStandardMaterial({ map: bannerA, roughness: 0.8 }),
        bannerB: new THREE.MeshStandardMaterial({ map: bannerB, roughness: 0.8 }),
      },
      textures: [floor, wall, ceiling, scoreboard, bannerA, bannerB],
    };
  });

  return (
    <group>
      <RoomShell
        theme={theme}
        floorMaterial={res.materials.floor}
        wallMaterial={res.materials.wall}
        ceilingMaterial={res.materials.ceiling}
        baseboard="#0b0f15"
      />

      {/* 观众席（南北两侧） */}
      <OcclusionGuard center={[0, FLOOR_Y + 0.7, -hw + 2.4]} radius={3.2}>
        <SpectatorSeats origin={[0, -hw + 3.6]} rows={4} cols={16} />
      </OcclusionGuard>
      <OcclusionGuard center={[0, FLOOR_Y + 0.6, hw - 2.2]} radius={3.0}>
        <SpectatorSeats origin={[0, hw - 3.6]} rows={3} cols={16} rotationY={SOUTH} />
      </OcclusionGuard>

      {/* 球桌四周围挡（顶面低于台呢，不会遮挡球桌） */}
      <BarrierBoard at={[0, -2.5]} length={6.6} />
      <BarrierBoard at={[0, 2.5]} length={6.6} />
      <BarrierBoard at={[-3.3, 0]} rotationY={WEST} length={5.0} />
      <BarrierBoard at={[3.3, 0]} rotationY={EAST} length={5.0} />

      {/* 选手椅 */}
      <OcclusionGuard center={[-4.7, FLOOR_Y + 0.5, -1.4]} radius={0.9}>
        <PlayerChair at={[-4.7, -1.4]} rotationY={WEST} />
      </OcclusionGuard>
      <OcclusionGuard center={[4.7, FLOOR_Y + 0.5, -1.4]} radius={0.9}>
        <PlayerChair at={[4.7, -1.4]} rotationY={EAST} />
      </OcclusionGuard>

      {/* 顶部桁架射灯 */}
      <Truss at={[0, -1.6]} y={5.6} length={12} lights={8} />
      <Truss at={[0, 1.6]} y={5.6} length={12} lights={8} />

      {/* 北墙记分屏 */}
      <WallPanel
        at={[0, -hw + 0.05]}
        y={4.2}
        rotationY={NORTH}
        w={5.2}
        h={2.2}
        material={res.materials.scoreboard}
        frameColor="#0b0f15"
        depth={0.1}
      />

      {/* 东西墙的赛事围板 */}
      <WallPanel at={[-hl + 0.05, -3]} y={2.6} rotationY={WEST} w={3} h={1.5} material={res.materials.bannerA} frameColor="#10151d" />
      <WallPanel at={[-hl + 0.05, 3]} y={2.6} rotationY={WEST} w={3} h={1.5} material={res.materials.bannerB} frameColor="#10151d" />
      <WallPanel at={[hl - 0.05, -3]} y={2.6} rotationY={EAST} w={3} h={1.5} material={res.materials.bannerB} frameColor="#10151d" />
      <WallPanel at={[hl - 0.05, 3]} y={2.6} rotationY={EAST} w={3} h={1.5} material={res.materials.bannerA} frameColor="#10151d" />
    </group>
  );
}
