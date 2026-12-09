import { useEffect, useState } from 'react';
import { GAME_SPECS } from '@/core/specs/tables';
import { useApp } from '@/state/store';
import type { MatchRecord } from '@/persistence/history';

const fmtDuration = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)} 分 ${String(s % 60).padStart(2, '0')} 秒`;
};

const fmtDate = (t: number): string => new Date(t).toLocaleString('zh-CN');

export function HistoryView() {
  const records = useApp((s) => s.records);
  const stats = useApp((s) => s.stats);
  const loadHistory = useApp((s) => s.loadHistory);
  const setScreen = useApp((s) => s.setScreen);
  const [selected, setSelected] = useState<MatchRecord | null>(null);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  return (
    <div className="h-full w-full overflow-y-auto bg-neutral-950 px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-5xl">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-neutral-100">比赛历史</h2>
          <button
            onClick={() => setScreen('lobby')}
            className="rounded-lg bg-neutral-800 px-4 py-2 text-sm text-neutral-200 hover:bg-neutral-700"
          >
            返回大厅
          </button>
        </div>

        {stats && (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
              <div className="text-xs text-neutral-400">总比赛数</div>
              <div className="mt-1 text-2xl font-semibold text-white">{stats.total}</div>
              <div className="text-xs text-neutral-500">其中双人对战 {stats.versusTotal}</div>
            </div>
            {(['chinese8', 'nineball', 'snooker'] as const).map((g) => (
              <div key={g} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                <div className="text-xs text-neutral-400">{GAME_SPECS[g].label}</div>
                <div className="mt-1 text-2xl font-semibold text-white">{stats.byGame[g]}</div>
                <div className="text-xs text-neutral-500">场</div>
              </div>
            ))}
          </div>
        )}

        {stats && stats.players.length > 0 && (
          <div className="mt-6 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="mb-3 text-sm font-semibold text-neutral-200">玩家胜场与胜率</div>
            <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="text-left text-neutral-400">
                  <th className="pb-2">玩家</th>
                  <th className="pb-2">场次</th>
                  <th className="pb-2">胜场</th>
                  <th className="pb-2">胜率</th>
                </tr>
              </thead>
              <tbody>
                {stats.players.map((p) => (
                  <tr key={p.name} className="border-t border-neutral-800 text-neutral-200">
                    <td className="py-2">{p.name}</td>
                    <td className="py-2">{p.matches}</td>
                    <td className="py-2">{p.wins}</td>
                    <td className="py-2">{(p.winRate * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="md:col-span-2 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="mb-3 text-sm font-semibold text-neutral-200">最近比赛</div>
            {records.length === 0 ? (
              <div className="py-8 text-center text-sm text-neutral-500">暂无比赛记录</div>
            ) : (
              <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm">
                <thead>
                  <tr className="text-left text-neutral-400">
                    <th className="pb-2">编号</th>
                    <th className="pb-2">日期</th>
                    <th className="pb-2">玩法</th>
                    <th className="pb-2">玩家</th>
                    <th className="pb-2">获胜者</th>
                    <th className="pb-2">比分</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr
                      key={r.no}
                      onClick={() => setSelected(r)}
                      className="cursor-pointer border-t border-neutral-800 text-neutral-200 hover:bg-neutral-800/60"
                    >
                      <td className="py-2">#{r.no}</td>
                      <td className="py-2 text-xs text-neutral-400">{fmtDate(r.finishedAt)}</td>
                      <td className="py-2">{GAME_SPECS[r.game].label}</td>
                      <td className="py-2">{r.players.filter(Boolean).join(' / ')}</td>
                      <td className="py-2">
                        {r.winner === null ? '—' : r.players[r.winner]}
                      </td>
                      <td className="py-2 font-mono">
                        {r.score[0]} : {r.score[1]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="mb-3 text-sm font-semibold text-neutral-200">比赛详情</div>
            {selected ? (
              <div className="space-y-2 text-sm text-neutral-300">
                <div>编号：#{selected.no}</div>
                <div>日期：{fmtDate(selected.finishedAt)}</div>
                <div>玩法：{GAME_SPECS[selected.game].label}</div>
                <div>模式：{selected.mode === 'versus' ? '双人对战' : '自由练习'}</div>
                <div>玩家：{selected.players.filter(Boolean).join(' / ')}</div>
                <div>
                  获胜者：{selected.winner === null ? '—' : selected.players[selected.winner]}
                </div>
                <div>
                  最终比分：{selected.score[0]} : {selected.score[1]}
                </div>
                <div>
                  击球次数：{selected.shots[0]} / {selected.shots[1]}
                </div>
                <div>比赛时长：{fmtDuration(selected.durationMs)}</div>
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-neutral-500">点击左侧列表查看详情</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
