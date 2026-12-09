import { useState } from 'react';
import { sound } from '@/audio/sound';
import { GAME_SPECS, type GameType } from '@/core/specs/tables';
import { useApp } from '@/state/store';

const GAMES: GameType[] = ['chinese8', 'nineball', 'snooker'];

export function Lobby() {
  const [game, setGame] = useState<GameType>('chinese8');
  const [mode, setMode] = useState<'practice' | 'versus'>('practice');
  const [p1, setP1] = useState('玩家一');
  const [p2, setP2] = useState('玩家二');
  const startMatch = useApp((s) => s.startMatch);
  const setScreen = useApp((s) => s.setScreen);

  const start = () => {
    sound.unlock();
    startMatch({
      game,
      mode,
      players: mode === 'versus' ? [p1.trim() || '玩家一', p2.trim() || '玩家二'] : ['练习者', ''],
    });
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-neutral-950 px-4 py-6 sm:px-6 sm:py-10">
      <div className="w-full max-w-4xl">
        <h1 className="text-center text-2xl font-bold tracking-wider text-neutral-100 sm:text-4xl">
          REAL BILLIARDS 3D
        </h1>
        <p className="mt-2 text-center text-sm text-neutral-400">
          真实物理驱动的 3D 台球模拟器 · 中式八球 / 美式九球 / 斯诺克
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {GAMES.map((g) => {
            const spec = GAME_SPECS[g];
            const active = g === game;
            return (
              <button
                key={g}
                onClick={() => setGame(g)}
                className={`rounded-xl border p-5 text-left transition ${
                  active
                    ? 'border-emerald-500 bg-emerald-950/40'
                    : 'border-neutral-800 bg-neutral-900/60 hover:border-neutral-700'
                }`}
              >
                <div className="text-lg font-semibold text-neutral-100">{spec.label}</div>
                <div className="mt-1 text-xs text-neutral-400">
                  台面 {Math.round(spec.dimensions.length * 1000)} ×{' '}
                  {Math.round(spec.dimensions.width * 1000)} mm · 球径{' '}
                  {(spec.dimensions.ballRadius * 2000).toFixed(2)} mm
                </div>
                <div className="mt-2 text-xs text-neutral-500">
                  {spec.ruleName} {spec.ruleVersion}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => setMode('practice')}
            className={`rounded-lg px-5 py-2.5 text-sm ${
              mode === 'practice'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
            }`}
          >
            单人自由练习
          </button>
          <button
            onClick={() => setMode('versus')}
            className={`rounded-lg px-5 py-2.5 text-sm ${
              mode === 'versus'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
            }`}
          >
            双人本地对战
          </button>
        </div>

        {mode === 'versus' && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <input
              value={p1}
              onChange={(e) => setP1(e.target.value)}
              maxLength={16}
              placeholder="玩家一名字"
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-emerald-500"
            />
            <span className="text-neutral-500">VS</span>
            <input
              value={p2}
              onChange={(e) => setP2(e.target.value)}
              maxLength={16}
              placeholder="玩家二名字"
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-emerald-500"
            />
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <button
            onClick={start}
            className="rounded-xl bg-emerald-600 px-10 py-3.5 text-lg font-semibold text-white transition hover:bg-emerald-500"
          >
            开始
          </button>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-3 text-sm">
          <button
            onClick={() => setScreen('history')}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-neutral-300 hover:bg-neutral-800"
          >
            比赛历史
          </button>
          <button
            onClick={() => setScreen('rules')}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-neutral-300 hover:bg-neutral-800"
          >
            玩法规则
          </button>
          <button
            onClick={() => setScreen('settings')}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-neutral-300 hover:bg-neutral-800"
          >
            设置
          </button>
        </div>
      </div>
    </div>
  );
}
