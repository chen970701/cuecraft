import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TableGeometry } from '../core/physics';
import type { GameSpec } from '../core/specs/tables';
import { useEnvTexture } from './envMap';
import { registerTexture, unregisterTexture } from './environments/perf';
import { FLOOR_Y } from './environments/themes';
import {
  APRON_HEIGHT,
  CUSHION_DEPTH,
  RAIL_TOP_Y,
  RAIL_WIDTH,
  boltPositions,
  buildCastingGeometries,
  buildCushionGeometry,
  buildFeltGeometry,
  buildFrameGeometries,
  buildPocketLinerGeometries,
  buildPocketThroat,
  buildPocketWell,
  rivetPositions,
} from './table/geometry';
import {
  makeBrushedNormal,
  makeBrushedRoughness,
  makeFeltTextures,
  makeLeatherTexture,
  makeWalnutTextures,
} from './table/textures';

interface Props {
  spec: GameSpec;
  geometry: TableGeometry;
}

/** 合并几何体（统一成非索引并对齐属性），减少 draw call */
function mergeAll(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const list = geos.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    if (!out.attributes.uv) {
      out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
    }
    return out;
  });
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  for (const g of geos) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

/** 长方体，UV 按世界尺寸（米）铺贴，木纹方向沿长度 */
function worldUVBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, pos.getX(i), pos.getZ(i));
    else if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pos.getZ(i), pos.getY(i));
    else uv.setXY(i, pos.getX(i), pos.getY(i));
  }
  return g;
}

/** 锥形方腿：木纹沿高度方向 */
function legGeometry(rTop: number, rBottom: number, height: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, height, 4, 1);
  g.rotateY(Math.PI / 4);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const ang = Math.atan2(pos.getZ(i), pos.getX(i));
    uv.setXY(i, y, ang * rTop);
  }
  return g;
}

/**
 * 台身裙边：四条围板围成的空心框（不是实心板）。
 * 必须是空心的——实心顶面会正好堵在台呢落袋圆孔下方，袋口就看不出深度。
 * 围板厚度 6 cm，袋井（落袋圆半径量级）完全落在空心区域内。
 */
function apronGeometry(outerL: number, outerW: number, height: number, thickness: number): THREE.BufferGeometry {
  const long = worldUVBox(outerL, height, thickness);
  const short = worldUVBox(thickness, height, outerW - thickness * 2);
  const z = outerW / 2 - thickness / 2;
  const x = outerL / 2 - thickness / 2;
  const parts = [
    long.clone().translate(0, 0, z),
    long.clone().translate(0, 0, -z),
    short.clone().translate(x, 0, 0),
    short.clone().translate(-x, 0, 0),
  ];
  const merged = mergeAll(parts);
  long.dispose();
  short.dispose();
  return merged;
}

/** 球桌：台呢、库边、木框、袋口、金属件与台身（外观升级，几何边界严格服从物理规格） */
export function Table({ spec, geometry }: Props) {
  const R = spec.dimensions.ballRadius;
  const contactHeight = spec.physics.cushionContactHeight;
  const outerL = geometry.length + 2 * (CUSHION_DEPTH + RAIL_WIDTH);
  const outerW = geometry.width + 2 * (CUSHION_DEPTH + RAIL_WIDTH);
  const legH = -FLOOR_Y - APRON_HEIGHT;
  // 显式持有环境贴图：材质自己的 envMapIntensity 才会生效（否则会被 scene.environmentIntensity 覆盖）
  const env = useEnvTexture();

  const assets = useMemo(() => {
    const wood = makeWalnutTextures();
    const felt = makeFeltTextures(spec, geometry.halfLength + CUSHION_DEPTH, geometry.halfWidth + CUSHION_DEPTH);
    const leather = makeLeatherTexture();
    const brushed = makeBrushedRoughness();
    const brushedNormal = makeBrushedNormal();

    // 木纹：UV 以米为单位，1 张贴图覆盖 1.0 m × 0.35 m
    for (const t of [wood.map, wood.roughnessMap, wood.normalMap]) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1, 2.9);
    }

    // 台呢纤维法线：每 6 cm 重复一次（整台 UV 为 0..1）
    const planeL = (geometry.halfLength + CUSHION_DEPTH) * 2;
    const planeW = (geometry.halfWidth + CUSHION_DEPTH) * 2;
    felt.normalMap.repeat.set(planeL / 0.06, planeW / 0.06);

    // 库边 / 袋口喉部用的绒面：UV 以米为单位
    const feltTile = felt.tileMap.clone();
    feltTile.repeat.set(1 / 0.06, 1 / 0.06);
    feltTile.needsUpdate = true;
    const feltTileNormal = felt.normalMap.clone();
    feltTileNormal.repeat.set(1 / 0.06, 1 / 0.06);
    feltTileNormal.needsUpdate = true;

    const woodMat = new THREE.MeshPhysicalMaterial({
      map: wood.map,
      roughnessMap: wood.roughnessMap,
      normalMap: wood.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 1,
      metalness: 0,
      // 薄层清漆：反射随木纹起伏变化，避免塑料感（强度克制，避免掠射角下发灰）
      clearcoat: 0.4,
      clearcoatRoughness: 0.36,
      envMapIntensity: 0.55,
    });
    const feltMat = new THREE.MeshPhysicalMaterial({
      map: felt.map,
      normalMap: felt.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.94,
      metalness: 0,
      // 绒面光泽：掠射角下泛起柔和的浅绿，是台呢质感的关键
      sheen: 1,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color('#4f9c78'),
      envMapIntensity: 0.35,
    });
    const clothMat = new THREE.MeshPhysicalMaterial({
      map: feltTile,
      normalMap: feltTileNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: new THREE.Color('#dfeae4'),
      roughness: 0.95,
      metalness: 0,
      sheen: 1,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color('#4f9c78'),
      envMapIntensity: 0.35,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      map: leather,
      color: new THREE.Color('#9c8676'),
      roughness: 0.72,
      metalness: 0,
      envMapIntensity: 0.5,
    });
    // 袋口斜面：环形斜面内外两侧都可能朝向相机，用双面材质
    const throatMat = new THREE.MeshStandardMaterial({
      map: leather,
      color: new THREE.Color('#6f5d51'),
      roughness: 0.8,
      metalness: 0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.25,
    });
    const wellWallMat = new THREE.MeshStandardMaterial({
      map: leather,
      color: new THREE.Color('#2e2520'),
      roughness: 0.95,
      metalness: 0,
      side: THREE.BackSide,
      envMapIntensity: 0.08,
    });
    const wellBottomMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#070504'),
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0,
    });
    // 金属件：做旧黄铜（压低饱和度与亮度，避免「金色贴纸」观感），
    // 拉丝粗糙度 + 拉丝法线让高光被拉成细长丝状反射
    const metalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#a3844f'),
      metalness: 1,
      roughness: 1,
      roughnessMap: brushed,
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      envMapIntensity: 1.35,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8d8f93'),
      metalness: 1,
      roughness: 0.42,
      envMapIntensity: 0.9,
    });
    const pearlMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d6d0c2'),
      roughness: 0.28,
      metalness: 0.15,
      envMapIntensity: 0.9,
    });
    const underMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#0d0a08'), roughness: 0.95 });

    // 显式绑定环境贴图（不能用 envMap: undefined 传参，three 会打印警告）
    if (env) {
      for (const mat of [woodMat, feltMat, clothMat, leatherMat, throatMat, wellWallMat, wellBottomMat, metalMat, darkMetalMat, pearlMat]) {
        mat.envMap = env;
      }
      underMat.envMap = env;
      underMat.envMapIntensity = 0.1;
    }

    return {
      // 登记到性能面板的贴图清单（名称以 table- 开头），便于核对显存占用
      textures: [
        ['table-walnut-color', wood.map],
        ['table-walnut-roughness', wood.roughnessMap],
        ['table-walnut-normal', wood.normalMap],
        ['table-felt-color', felt.map],
        ['table-felt-normal', felt.normalMap],
        ['table-felt-tile', felt.tileMap],
        ['table-felt-tile-clone', feltTile],
        ['table-felt-normal-clone', feltTileNormal],
        ['table-leather', leather],
        ['table-brushed-roughness', brushed],
        ['table-brushed-normal', brushedNormal],
      ] as [string, THREE.Texture][],
      materials: { woodMat, feltMat, clothMat, leatherMat, throatMat, wellWallMat, wellBottomMat, metalMat, darkMetalMat, pearlMat, underMat },
    };
  }, [spec, geometry, env]);

  // 贴图登记到性能面板（挂载时登记，卸载时在清理函数里注销）
  useEffect(() => {
    for (const [name, t] of assets.textures) registerTexture(name, t);
  }, [assets]);

  const geos = useMemo(() => {
    const wells = geometry.pockets.map((p) => buildPocketWell(p));
    const legs = geometry.length > 3 ? [-outerL / 2 + 0.24, 0, outerL / 2 - 0.24] : [-outerL / 2 + 0.24, outerL / 2 - 0.24];
    const legZs = [-outerW / 2 + 0.22, outerW / 2 - 0.22];
    const legGeos: THREE.BufferGeometry[] = [];
    const footGeos: THREE.BufferGeometry[] = [];
    for (const x of legs) {
      for (const z of legZs) {
        const leg = legGeometry(0.085, 0.055, legH);
        leg.translate(x, -APRON_HEIGHT - legH / 2, z);
        legGeos.push(leg);
        const foot = new THREE.CylinderGeometry(0.062, 0.058, 0.024, 20);
        foot.translate(x, -APRON_HEIGHT - legH + 0.012, z);
        footGeos.push(foot);
      }
    }
    return {
      felt: buildFeltGeometry(geometry),
      cushions: mergeAll(geometry.rails.map((r) => buildCushionGeometry(r, geometry, R, contactHeight))),
      frame: mergeAll(buildFrameGeometries(geometry)),
      castings: mergeAll(buildCastingGeometries(geometry)),
      liners: mergeAll(buildPocketLinerGeometries(geometry)),
      throats: mergeAll(geometry.pockets.map((p) => buildPocketThroat(p))),
      walls: mergeAll(wells.map((w) => w.wall)),
      bottoms: mergeAll(wells.map((w) => w.bottom)),
      apron: apronGeometry(outerL - 0.03, outerW - 0.03, APRON_HEIGHT, 0.06),
      plinth: apronGeometry(outerL - 0.012, outerW - 0.012, 0.022, 0.075),
      legs: mergeAll(legGeos),
      feet: mergeAll(footGeos),
      rivet: new THREE.CylinderGeometry(0.0042, 0.0042, 0.0022, 12),
      bolt: new THREE.CylinderGeometry(0.0062, 0.0062, 0.0016, 16),
      diamond: new THREE.CircleGeometry(0.0054, 4).rotateX(-Math.PI / 2),
    };
  }, [geometry, R, contactHeight, outerL, outerW, legH]);

  useEffect(
    () => () => {
      for (const [, t] of assets.textures) unregisterTexture(t);
      for (const m of Object.values(assets.materials)) m.dispose();
      for (const g of Object.values(geos)) g.dispose();
    },
    [assets, geos],
  );

  const rivets = useMemo(() => rivetPositions(geometry), [geometry]);
  const bolts = useMemo(() => boltPositions(geometry), [geometry]);
  const diamonds = useMemo(() => {
    if (spec.game === 'snooker') return [];
    const mid = CUSHION_DEPTH + RAIL_WIDTH / 2;
    const y = RAIL_TOP_Y + 0.0006;
    const pts: THREE.Vector3[] = [];
    const hl = geometry.halfLength;
    const hw = geometry.halfWidth;
    for (const k of [0.25, 0.5, 0.75]) {
      for (const sx of [-1, 1]) {
        pts.push(new THREE.Vector3(sx * hl * k, y, -(hw + mid)));
        pts.push(new THREE.Vector3(sx * hl * k, y, hw + mid));
      }
      pts.push(new THREE.Vector3(hl + mid, y, -hw + 2 * hw * k));
      pts.push(new THREE.Vector3(-(hl + mid), y, -hw + 2 * hw * k));
    }
    return pts;
  }, [geometry, spec.game]);

  const m = assets.materials;

  return (
    <group>
      {/* 台呢（按物理落袋圆开孔） */}
      <mesh geometry={geos.felt} material={m.feltMat} receiveShadow />

      {/* 库边（鼻线位置与高度严格取自物理规格） */}
      <mesh geometry={geos.cushions} material={m.clothMat} castShadow receiveShadow />

      {/* 木框 */}
      <mesh geometry={geos.frame} material={m.woodMat} castShadow receiveShadow />

      {/* 金属角件 / 中袋件 */}
      <mesh geometry={geos.castings} material={m.metalMat} castShadow receiveShadow />

      {/* 袋口内衬（皮革） */}
      <mesh geometry={geos.liners} material={m.leatherMat} castShadow receiveShadow />

      {/* 袋口喉部斜面（皮革，向落袋圆倾斜） */}
      <mesh geometry={geos.throats} material={m.throatMat} receiveShadow />

      {/* 袋井：内壁 + 井底（真实深度） */}
      <mesh geometry={geos.walls} material={m.wellWallMat} />
      <mesh geometry={geos.bottoms} material={m.wellBottomMat} />

      {/* 铆钉 / 螺栓 / 瞄准钻石标记 */}
      <Instances geometry={geos.rivet} material={m.metalMat} points={rivets} />
      <Instances geometry={geos.bolt} material={m.darkMetalMat} points={bolts} />
      {diamonds.length > 0 && <Instances geometry={geos.diamond} material={m.pearlMat} points={diamonds} />}

      {/* 铭牌 */}
      <mesh position={[0, RAIL_TOP_Y + 0.0008, -(geometry.halfWidth + CUSHION_DEPTH + RAIL_WIDTH * 0.5)]} material={m.metalMat}>
        <boxGeometry args={[0.16, 0.0016, 0.03]} />
      </mesh>

      {/* 台身裙边（空心围框）+ 底边线脚 */}
      <mesh position={[0, -APRON_HEIGHT / 2 - 0.002, 0]} geometry={geos.apron} material={m.woodMat} castShadow receiveShadow />
      <mesh position={[0, -APRON_HEIGHT + 0.009, 0]} geometry={geos.plinth} material={m.woodMat} castShadow receiveShadow />
      {/* 台底封板（避免从袋井或桌下看穿） */}
      <mesh position={[0, -APRON_HEIGHT + 0.004, 0]} material={m.underMat}>
        <boxGeometry args={[outerL - 0.05, 0.008, outerW - 0.05]} />
      </mesh>

      {/* 桌腿与金属脚套 */}
      <mesh geometry={geos.legs} material={m.woodMat} castShadow />
      <mesh geometry={geos.feet} material={m.metalMat} />
    </group>
  );
}

/** 重复小零件的实例化渲染（一个 draw call） */
function Instances({
  geometry,
  material,
  points,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  points: THREE.Vector3[];
}) {
  const mesh = useMemo(() => {
    const inst = new THREE.InstancedMesh(geometry, material, points.length);
    const m = new THREE.Matrix4();
    points.forEach((p, i) => {
      m.makeTranslation(p.x, p.y, p.z);
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    return inst;
  }, [geometry, material, points]);
  useEffect(
    () => () => {
      mesh.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}
