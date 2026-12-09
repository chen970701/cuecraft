import { ENVIRONMENT_IDS, THEMES } from '@/render/environments/themes';
import { useApp } from '@/state/store';

export function SettingsView() {
  const volume = useApp((s) => s.volume);
  const muted = useApp((s) => s.muted);
  const aimAssist = useApp((s) => s.aimAssist);
  const aimGuide = useApp((s) => s.aimGuide);
  const environment = useApp((s) => s.environment);
  const setVolume = useApp((s) => s.setVolume);
  const setMuted = useApp((s) => s.setMuted);
  const toggleAimAssist = useApp((s) => s.toggleAimAssist);
  const toggleAimGuide = useApp((s) => s.toggleAimGuide);
  const setEnvironment = useApp((s) => s.setEnvironment);
  const setScreen = useApp((s) => s.setScreen);

  return (
    <div className="flex h-full w-full items-start justify-center overflow-y-auto bg-neutral-950 px-4 py-6 sm:items-center sm:px-6 sm:py-8">
      <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
        <h2 className="text-xl font-bold text-neutral-100">设置</h2>

        <div className="mt-6 space-y-5">
          <div>
            <div className="mb-2 text-sm text-neutral-300">室内环境</div>
            <div className="space-y-2">
              {ENVIRONMENT_IDS.map((id) => {
                const theme = THEMES[id];
                const active = id === environment;
                return (
                  <button
                    key={id}
                    data-testid={`env-${id}`}
                    onClick={() => setEnvironment(id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-950/40'
                        : 'border-neutral-800 bg-neutral-900/60 hover:border-neutral-700'
                    }`}
                  >
                    <div className="text-sm font-medium text-neutral-100">{theme.name}</div>
                    <div className="text-xs text-neutral-500">{theme.tagline}</div>
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 text-xs text-neutral-500">
              环境只影响画面，不影响物理与比赛；进入球局后也可以在右下角随时切换。
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-sm text-neutral-300">
              <span>音量</span>
              <span className="font-mono">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>

          <label className="flex items-center justify-between text-sm text-neutral-300">
            <span>静音</span>
            <input
              type="checkbox"
              checked={muted}
              onChange={(e) => setMuted(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between text-sm text-neutral-300">
            <span>默认显示瞄准线</span>
            <input
              type="checkbox"
              checked={aimAssist}
              onChange={toggleAimAssist}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between text-sm text-neutral-300">
            <span>默认显示目标球方向（新手辅助）</span>
            <input
              type="checkbox"
              checked={aimGuide}
              onChange={toggleAimGuide}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          <div className="text-xs text-neutral-500">
            音效全部由物理事件实时触发：球球碰撞、球与库边、球杆击球、球进袋、球体滚动，音量随冲击速度变化。
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={() => setScreen('lobby')}
            className="rounded-lg bg-neutral-800 px-4 py-2 text-sm text-neutral-200 hover:bg-neutral-700"
          >
            返回大厅
          </button>
        </div>
      </div>
    </div>
  );
}
