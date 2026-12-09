import { useEffect, useState } from 'react';
import { perfStats, textureBytes, textureList } from '@/render/environments/perf';

const mb = (bytes: number): string => `${(bytes / 1048576).toFixed(1)} MB`;

/**
 * 性能与资源面板：显示帧率、draw call、三角形、GPU 资源、阴影开销与贴图显存。
 * 数据由渲染循环里的 PerfProbe 实时更新（见 render/environments/PerfProbe.tsx）。
 */
export function PerfPanel() {
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 500);
    return () => clearInterval(id);
  }, []);

  const s = perfStats;
  const textures = textureList();
  const rows: [string, string][] = [
    ['环境', s.environment],
    ['帧率', `${s.fps.toFixed(0)} FPS`],
    ['单帧耗时', `${s.frameMs.toFixed(1)} ms（最慢 ${s.worstFrameMs.toFixed(0)} ms）`],
    ['draw call', `${s.calls}`],
    ['三角形', `${s.triangles.toLocaleString()}`],
    ['几何体（GPU）', `${s.geometries}`],
    ['纹理（GPU）', `${s.textures}`],
    ['着色器程序', `${s.programs}`],
    ['贴图显存', mb(textureBytes())],
    ['阴影光源', `${s.shadowLights} 个 · 阴影贴图 ${s.shadowMapSize}px · 投影物体 ${s.shadowCasters} 个`],
    ['渲染像素比', `${s.pixelRatio.toFixed(2)}（自适应调整 ${s.dprAdjustments} 次）`],
  ];

  return (
    <div
      data-testid="perf-panel"
      className="pointer-events-auto w-80 rounded-lg border border-neutral-700 bg-neutral-900/95 p-3 text-xs text-neutral-300 shadow-lg"
    >
      <div className="mb-2 font-semibold text-neutral-100">性能与资源</div>
      <div className="space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2">
            <span className="text-neutral-400">{k}</span>
            <span className="font-mono text-neutral-100">{v}</span>
          </div>
        ))}
      </div>
      {textures.length > 0 && (
        <div className="mt-2 border-t border-neutral-800 pt-2">
          <div className="mb-1 text-neutral-400">贴图明细</div>
          <div className="max-h-32 space-y-0.5 overflow-y-auto">
            {textures.map((t) => (
              <div key={t.name} className="flex justify-between gap-2 font-mono text-[11px]">
                <span className="truncate text-neutral-300">{t.name}</span>
                <span className="text-neutral-400">
                  {t.width}×{t.height} · {mb(t.bytes)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
