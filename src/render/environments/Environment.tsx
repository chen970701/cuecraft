import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { setEnvTexture } from '../envMap';
import { ClubRoom } from './ClubRoom';
import { ModernRoom } from './ModernRoom';
import { THEMES } from './themes';
import type { EnvironmentId, EnvironmentTheme } from './types';
import { VenueHall } from './VenueHall';

/** 环境反射贴图：只在场景挂载时生成一次，切换环境时只调整强度 */
export function Reflections() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const rt = pmrem.fromScene(new RoomEnvironment(), 0.04);
    const prev = scene.environment;
    scene.environment = rt.texture;
    // 发布给需要独立反射强度的材质（球桌金属件 / 台呢 / 袋井）
    setEnvTexture(rt.texture);
    return () => {
      scene.environment = prev;
      setEnvTexture(null);
      rt.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** 背景、雾与环境反射强度：随环境切换，卸载时恢复原值 */
function Atmosphere({ theme }: { theme: EnvironmentTheme }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const prevBg = scene.background;
    const prevFog = scene.fog;
    const prevIntensity = scene.environmentIntensity;
    scene.background = new THREE.Color(theme.background);
    scene.fog = theme.fog ? new THREE.Fog(theme.fog.color, theme.fog.near, theme.fog.far) : null;
    scene.environmentIntensity = theme.envMapIntensity;
    return () => {
      scene.background = prevBg;
      scene.fog = prevFog;
      scene.environmentIntensity = prevIntensity;
    };
  }, [scene, theme]);
  return null;
}

function Lights({ theme, length, width }: { theme: EnvironmentTheme; length: number; width: number }) {
  // 主光：从球桌正上方打下的聚光（全场唯一投射阴影的光源）。
  // 用聚光而不是平行光，是为了让球桌成为画面里最亮的部分、四周自然压暗——
  // 这是「有氛围」和「均匀平光」最直接的区别。
  const spotHeight = theme.keyLight.height;
  // 让光锥正好盖住整张球桌（长边两端留一点余量）
  const need = Math.hypot(length / 2 + 0.35, width / 2 + 0.35);
  const angle = Math.min(1.05, Math.atan(need / spotHeight) * 1.12);
  return (
    <>
      <ambientLight color={theme.ambient.color} intensity={theme.ambient.intensity} />
      <hemisphereLight args={[theme.hemisphere.sky, theme.hemisphere.ground, theme.hemisphere.intensity]} />
      <spotLight
        position={[0.25, spotHeight, 0.35]}
        target-position={[0, 0, 0]}
        angle={angle}
        penumbra={theme.keyLight.penumbra}
        decay={2}
        distance={spotHeight * 2.6}
        intensity={theme.keyLight.intensity}
        color={theme.keyLight.color}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.6}
        shadow-camera-far={spotHeight + 3}
        shadow-bias={-0.0006}
        shadow-focus={0.9}
      />
      {theme.fillLights.map((l, i) => (
        <pointLight key={i} position={l.position} color={l.color} intensity={l.intensity} distance={l.distance} decay={2} />
      ))}
    </>
  );
}

/**
 * 环境根组件：背景 / 雾 / 灯光 + 具体的室内场景。
 * 只负责渲染，不触碰任何物理状态——切换环境不会影响球局。
 */
export function Environment({ id, length, width }: { id: EnvironmentId; length: number; width: number }) {
  const theme = THEMES[id];
  return (
    <>
      <Atmosphere theme={theme} />
      <Lights theme={theme} length={length} width={width} />
      {id === 'modern' && <ModernRoom theme={theme} />}
      {id === 'club' && <ClubRoom theme={theme} />}
      {id === 'venue' && <VenueHall theme={theme} />}
    </>
  );
}
