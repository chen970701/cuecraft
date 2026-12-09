import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { perfStats } from './perf';

/**
 * 性能探针：每帧统计帧时间，每秒汇总一次渲染指标，
 * 并在帧率不足时自动降低渲染分辨率（自适应分辨率），保证低端设备也能流畅运行。
 *
 * 只读取渲染器信息，不参与任何物理计算。
 */
export function PerfProbe({ environment }: { environment: string }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const setDpr = useThree((s) => s.setDpr);
  const acc = useRef({ frames: 0, time: 0, worst: 0, slow: 0, fast: 0 });

  useFrame((_, delta) => {
    const a = acc.current;
    const ms = delta * 1000;
    perfStats.frames += 1;
    perfStats.frameMs = perfStats.frameMs > 0 ? perfStats.frameMs * 0.9 + ms * 0.1 : ms;
    perfStats.fps = 1000 / Math.max(1, perfStats.frameMs);

    a.frames += 1;
    a.time += delta;
    if (ms > a.worst) a.worst = ms;
    if (a.time < 1) return;

    const avgFps = a.frames / a.time;
    perfStats.worstFrameMs = a.worst;
    perfStats.environment = environment;
    perfStats.calls = gl.info.render.calls;
    perfStats.triangles = gl.info.render.triangles;
    perfStats.geometries = gl.info.memory.geometries;
    perfStats.textures = gl.info.memory.textures;
    perfStats.programs = gl.info.programs?.length ?? 0;
    perfStats.pixelRatio = gl.getPixelRatio();

    let shadowLights = 0;
    let shadowMapSize = 0;
    let shadowCasters = 0;
    scene.traverse((o) => {
      const light = o as THREE.DirectionalLight;
      if (light.isLight && light.castShadow) {
        shadowLights += 1;
        if (light.shadow?.mapSize) shadowMapSize = light.shadow.mapSize.x;
      }
      if ((o as THREE.Mesh).isMesh && o.castShadow && o.visible) shadowCasters += 1;
    });
    perfStats.shadowLights = shadowLights;
    perfStats.shadowMapSize = shadowMapSize;
    perfStats.shadowCasters = shadowCasters;

    // 自适应分辨率：帧率持续偏低就降一档，持续充裕再升回去
    const current = gl.getPixelRatio();
    const maxDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    if (avgFps < 27 && current > 1) {
      a.slow += 1;
      if (a.slow >= 2) {
        setDpr(Math.max(1, current - 0.25));
        perfStats.dprAdjustments += 1;
        a.slow = 0;
      }
    } else {
      a.slow = 0;
    }
    if (avgFps > 57 && current < maxDpr) {
      a.fast += 1;
      if (a.fast >= 4) {
        setDpr(Math.min(maxDpr, current + 0.25));
        perfStats.dprAdjustments += 1;
        a.fast = 0;
      }
    } else {
      a.fast = 0;
    }

    a.frames = 0;
    a.time = 0;
    a.worst = 0;
  });

  return null;
}
