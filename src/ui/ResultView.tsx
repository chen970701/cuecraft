import { GAME_SPECS } from '@/core/specs/tables';
import { useApp } from '@/state/store';

const fmtDuration = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)} 分 ${String(s % 60).padStart(2, '0')} 秒`;
};

export function ResultView() {
  const result = useApp((s) => s.lastResult);
  const rematch = useApp((s) => s.rematch);
  const setScreen = useApp((s) => s.setScreen);

  if (!result) {
    return (
      <div className="flex h-full items-center justify-center bg-neutral-950">
        <button
          onClick={() => setScreen('lobby')}
          className="rounded-lg bg-neutral-800 px-4 py-2 text-neutral-200"
        >
          返回大厅
        </button>
      </div>
    );
  }

  const spec = GAME_SPECS[result.game];
  const isVersus = result.mode === 'versus';
  const winnerName = result.winner === null ? '无' : result.players[result.winner];

  return (
    <div className="flex h-full w-full items-center justify-center bg-neutral-950 px-4 py-6 sm:px-6">
      <div className="w-full max-w-xl rounded-2xl border border-neutral-800 bg-neutral-900/80 p-5 sm:p-8">
        <div className="text-center text-xs text-neutral-400">
          {spec.label} · {isVersus ? '双人对战' : '自由练习'} · 比赛编号 #{result.startedAt}
        </div>
        <h2 className="mt-2 text-center text-3xl font-bold text-emerald-400">
          {isVersus ? `${winnerName} 获胜` : '练习完成'}
        </h2>

        <div className="mt-6 grid grid-cols-2 gap-4">
          {result.players.map((name, i) =>
            name ? (
              <div
                key={i}
                className={`rounded-xl border p-4 ${
                  result.winner === i
                    ? 'border-emerald-500 bg-emerald-950/30'
                    : 'border-neutral-800 bg-neutral-900'
                }`}
              >
                <div className="text-sm text-neutral-400">玩家 {i + 1}</div>
                <div className="text-lg font-semibold text-neutral-100">{name}</div>
                <div className="mt-2 text-sm text-neutral-300">
                  最终比分：<span className="font-mono text-white">{result.score[i]}</span>
                </div>
                <div className="text-sm text-neutral-300">
                  击球次数：<span className="font-mono text-white">{result.shots[i]}</span>
                </div>
              </div>
            ) : null,
          )}
        </div>

        <div className="mt-6 flex justify-between border-t border-neutral-800 pt-4 text-sm text-neutral-400">
          <span>获胜者：{winnerName}</span>
          <span>比赛时长：{fmtDuration(result.durationMs)}</span>
        </div>

        <div className="mt-6 flex justify-center gap-3">
          <button
            onClick={rematch}
            className="rounded-lg bg-emerald-600 px-6 py-2.5 text-white hover:bg-emerald-500"
          >
            再来一局
          </button>
          <button
            onClick={() => setScreen('lobby')}
            className="rounded-lg bg-neutral-800 px-6 py-2.5 text-neutral-200 hover:bg-neutral-700"
          >
            返回大厅
          </button>
        </div>
      </div>
    </div>
  );
}
