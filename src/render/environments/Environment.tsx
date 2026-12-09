import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
    return () => {
      scene.environment = prev;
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
  return (
    <>
      <ambientLight color={theme.ambient.color} intensity={theme.ambient.intensity} />
      <hemisphereLight args={[theme.hemisphere.sky, theme.hemisphere.ground, theme.hemisphere.intensity]} />
      {/* 主光：全场唯一投射阴影的光源，阴影范围只覆盖球桌 */}
      <directionalLight
        position={[0.3, 3.2, 0.5]}
        intensity={theme.keyLight.intensity}
        color={theme.keyLight.color}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-(length / 2 + 0.7)}
        shadow-camera-right={length / 2 + 0.7}
        shadow-camera-top={width / 2 + 0.7}
        shadow-camera-bottom={-(width / 2 + 0.7)}
        shadow-camera-near={0.5}
        shadow-camera-far={7}
        shadow-bias={-0.0004}
      />
      {theme.fillLights.map((l, i) => (
        <pointLight key={i} position={l.position} color={l.color} intensity={l.intensity} distance={l.distance} />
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
