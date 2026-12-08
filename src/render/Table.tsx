import { useEffect, useMemo } from 'react';
import type { TableGeometry } from '../core/physics';
import type { GameSpec } from '../core/specs/tables';
import { makeFeltTexture } from './textures';

interface Props {
  spec: GameSpec;
  geometry: TableGeometry;
}

const CUSHION_DEPTH = 0.05;
const CUSHION_HEIGHT = 0.037;
const RAIL_WIDTH = 0.13;
const RAIL_HEIGHT = 0.055;

const WOOD = '#4a2c18';
const WOOD_DARK = '#2a1a0f';
const CUSHION = '#175a3a';

/** 球桌：台呢、库边、木框、袋口与桌腿 */
export function Table({ spec, geometry }: Props) {
  const { length, width, halfLength, halfWidth } = geometry;

  const cushions = useMemo(
    () =>
      geometry.rails.map((rail) => {
        const dx = rail.bx - rail.ax;
        const dy = rail.by - rail.ay;
        const len = Math.hypot(dx, dy);
        const mx = (rail.ax + rail.bx) / 2;
        const my = (rail.ay + rail.by) / 2;
        // 库边向外延伸：中心点沿法向的反方向移动半个库深
        const cx = mx - rail.nx * (CUSHION_DEPTH / 2);
        const cy = my - rail.ny * (CUSHION_DEPTH / 2);
        const horizontal = Math.abs(dx) > Math.abs(dy);
        return {
          id: rail.id,
          position: [cx, CUSHION_HEIGHT / 2, -cy] as [number, number, number],
          args: (horizontal
            ? [len, CUSHION_HEIGHT, CUSHION_DEPTH]
            : [CUSHION_DEPTH, CUSHION_HEIGHT, len]) as [number, number, number],
        };
      }),
    [geometry],
  );

  const outerL = length + 2 * (CUSHION_DEPTH + RAIL_WIDTH);
  const outerW = width + 2 * (CUSHION_DEPTH + RAIL_WIDTH);
  const railCenterL = halfLength + CUSHION_DEPTH + RAIL_WIDTH / 2;
  const railCenterW = halfWidth + CUSHION_DEPTH + RAIL_WIDTH / 2;

  // 台呢贴图（含绒面颗粒与开球线 / D 区 / 置球点标记）
  const feltHalfL = halfLength + CUSHION_DEPTH;
  const feltHalfW = halfWidth + CUSHION_DEPTH;
  const feltMap = useMemo(() => makeFeltTexture(spec, feltHalfL, feltHalfW), [spec, feltHalfL, feltHalfW]);
  useEffect(() => () => feltMap.dispose(), [feltMap]);

  return (
    <group>
      {/* 台呢 */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[feltHalfL * 2, feltHalfW * 2]} />
        <meshStandardMaterial map={feltMap} roughness={0.95} metalness={0} />
      </mesh>

      {/* 库边 */}
      {cushions.map((c) => (
        <mesh key={c.id} position={c.position} castShadow receiveShadow>
          <boxGeometry args={c.args} />
          <meshStandardMaterial color={CUSHION} roughness={0.9} />
        </mesh>
      ))}

      {/* 木框（四条） */}
      {[
        { pos: [0, RAIL_HEIGHT / 2, -railCenterW], args: [outerL, RAIL_HEIGHT, RAIL_WIDTH] },
        { pos: [0, RAIL_HEIGHT / 2, railCenterW], args: [outerL, RAIL_HEIGHT, RAIL_WIDTH] },
        { pos: [railCenterL, RAIL_HEIGHT / 2, 0], args: [RAIL_WIDTH, RAIL_HEIGHT, outerW] },
        { pos: [-railCenterL, RAIL_HEIGHT / 2, 0], args: [RAIL_WIDTH, RAIL_HEIGHT, outerW] },
      ].map((r, i) => (
        <mesh key={i} position={r.pos as [number, number, number]} castShadow receiveShadow>
          <boxGeometry args={r.args as [number, number, number]} />
          <meshStandardMaterial color={WOOD} roughness={0.45} metalness={0.05} />
        </mesh>
      ))}

      {/* 袋口 */}
      {geometry.pockets.map((p) => (
        <mesh key={p.id} position={[p.x, 0.002, -p.y]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[p.radius + 0.012, 32]} />
          <meshBasicMaterial color="#050505" />
        </mesh>
      ))}

      {/* 台身与桌腿（顶面低于台呢 2mm，避免与台呢共面产生 z-fighting） */}
      <mesh position={[0, -0.062, 0]} receiveShadow>
        <boxGeometry args={[outerL, 0.12, outerW]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.6} />
      </mesh>
      {[
        [-outerL / 2 + 0.2, -0.45, -outerW / 2 + 0.2],
        [outerL / 2 - 0.2, -0.45, -outerW / 2 + 0.2],
        [-outerL / 2 + 0.2, -0.45, outerW / 2 - 0.2],
        [outerL / 2 - 0.2, -0.45, outerW / 2 - 0.2],
      ].map((p, i) => (
        <mesh key={i} position={p as [number, number, number]} castShadow>
          <boxGeometry args={[0.14, 0.66, 0.14]} />
          <meshStandardMaterial color={WOOD_DARK} roughness={0.6} />
        </mesh>
      ))}

      {/* 地面（接收阴影） */}
      <mesh position={[0, -0.78, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial color="#14161a" roughness={1} />
      </mesh>
    </group>
  );
}
