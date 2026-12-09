import * as THREE from 'three';
import { boxGeo, planeGeo, stdMat } from './shared';
import { FLOOR_Y } from './themes';
import type { EnvironmentTheme } from './types';

interface Props {
  theme: EnvironmentTheme;
  floorMaterial: THREE.Material;
  wallMaterial: THREE.Material;
  ceilingMaterial: THREE.Material;
  baseboard?: string;
}

/**
 * 房间外壳：地面、四面墙、天花板与踢脚线。
 *
 * 全部为朝内的单面平面：相机被限制在房间内部（见 cameraBounds），
 * 因此墙面与天花板永远不会挡在相机和球桌之间。
 */
export function RoomShell({ theme, floorMaterial, wallMaterial, ceilingMaterial, baseboard }: Props) {
  const { halfLength: hl, halfWidth: hw, height } = theme.room;
  const wallY = FLOOR_Y + height / 2;
  const ceilingY = FLOOR_Y + height;
  const baseMat = stdMat({ color: baseboard ?? '#2a2a2a', roughness: 0.6 });
  const baseH = 0.1;
  const baseT = 0.025;

  return (
    <group>
      {/* 地面（接收球桌与家具的阴影） */}
      <mesh
        position={[0, FLOOR_Y, 0]}
        rotation-x={-Math.PI / 2}
        geometry={planeGeo(hl * 2, hw * 2)}
        material={floorMaterial}
        receiveShadow
      />
      {/* 天花板（朝下） */}
      <mesh
        position={[0, ceilingY, 0]}
        rotation-x={Math.PI / 2}
        geometry={planeGeo(hl * 2, hw * 2)}
        material={ceilingMaterial}
      />
      {/* 四面墙（朝内） */}
      <mesh position={[0, wallY, -hw]} geometry={planeGeo(hl * 2, height)} material={wallMaterial} />
      <mesh
        position={[0, wallY, hw]}
        rotation-y={Math.PI}
        geometry={planeGeo(hl * 2, height)}
        material={wallMaterial}
      />
      <mesh
        position={[-hl, wallY, 0]}
        rotation-y={Math.PI / 2}
        geometry={planeGeo(hw * 2, height)}
        material={wallMaterial}
      />
      <mesh
        position={[hl, wallY, 0]}
        rotation-y={-Math.PI / 2}
        geometry={planeGeo(hw * 2, height)}
        material={wallMaterial}
      />
      {/* 踢脚线 */}
      {baseboard !== undefined && (
        <>
          <mesh position={[0, FLOOR_Y + baseH / 2, -hw + baseT / 2]} geometry={boxGeo(hl * 2, baseH, baseT)} material={baseMat} />
          <mesh position={[0, FLOOR_Y + baseH / 2, hw - baseT / 2]} geometry={boxGeo(hl * 2, baseH, baseT)} material={baseMat} />
          <mesh position={[-hl + baseT / 2, FLOOR_Y + baseH / 2, 0]} geometry={boxGeo(baseT, baseH, hw * 2)} material={baseMat} />
          <mesh position={[hl - baseT / 2, FLOOR_Y + baseH / 2, 0]} geometry={boxGeo(baseT, baseH, hw * 2)} material={baseMat} />
        </>
      )}
    </group>
  );
}
