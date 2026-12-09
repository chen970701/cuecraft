import { useState } from 'react';
import type { Match } from '@/core/game/match';
import { ENVIRONMENT_IDS, THEMES } from '@/render/environments/themes';
import type { EnvironmentId } from '@/render/environments/types';
import { liveRefs, useApp } from '@/state/store';
import { AimReadout } from './AimReadout';
import { PerfPanel } from './PerfPanel';
import { TipPad } from './TipPad';

const fmtDuration = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m} 分 ${String(s % 60).padStart(2, '0')} 秒`;
};

export function Hud({ match }: { match: Match }) {
  const revision = useApp((s) => s.revision);
  const power = useApp((s) => s.power);
  const tipX = useApp((s) => s.tipX);
  const tipY = useApp((s) => s.tipY);
  const cameraMode = useApp((s) => s.cameraMode);
  const observing = useApp((s) => s.observing);
  const environment = useApp((s) => s.environment);
  const setEnvironment = useApp((s) => s.setEnvironment);
  const [showPerf, setShowPerf] = useState(false);
  const aimLocked = useApp((s) => s.aimLocked);
  const aimAssist = useApp((s) => s.aimAssist);
  const aimGuide = useApp((s) => s.aimGuide);
  const message = useApp((s) => s.message);
  const placing = useApp((s) => s.placing);
  const decision = useApp((s) => s.decision);
  const setPower = useApp((s) => s.setPower);
  const setTip = useApp((s) => s.setTip);
  const setCameraMode = useApp((s) => s.setCameraMode);
  const toggleObserving = useApp((s) => s.toggleObserving);
  const toggleAimLock = useApp((s) => s.toggleAimLock);
  const resetView = useApp((s) => s.resetView);
  const toggleAimAssist = useApp((s) => s.toggleAimAssist);
  const toggleAimGuide = useApp((s) => s.toggleAimGuide);
  const requestShot = useApp((s) => s.requestShot);
  const resolveDecision = useApp((s) => s.resolveDecision);
  const declarePushOut = useApp((s) => s.declarePushOut);
  const nominateFreeBall = useApp((s) => s.nominateFreeBall);
  const concede = useApp((s) => s.concede);
  const quitMatch = useApp((s) => s.quitMatch);

  void revision;

  const isVersus = match.config.mode === 'versus';
  const players = match.config.players;
  const current = match.currentPlayer;
  // 自由球阶段：母球当前位置合法时即可直接击球（也可先点击台面重新摆放）
  const placingReady = placing
    ? match.canPlaceCueBall(match.cueBall.x, match.cueBall.y)
    : true;
  const canShoot = match.phase === 'aiming' && placingReady && !liveRefs.strike && !observing;
  const objective = match.objective();
  const elapsed = Date.now() - match.startedAt;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 text-sm">
      {/* 顶部：信息栏 + 提示与玩家决策（都放在上方，避免遮挡台面） */}
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto rounded-lg bg-neutral-900/80 px-4 py-2 backdrop-blur">
          <div className="text-xs text-neutral-400">{match.spec.label} · {match.config.mode === 'versus' ? '双人对战' : '自由练习'}</div>
          <div className="mt-0.5 text-neutral-100">{objective}</div>
        </div>

        <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-neutral-900/80 px-4 py-2 backdrop-blur">
          {isVersus ? (
            players.map((name, i) => (
              <div
                key={i}
                className={`rounded px-3 py-1 ${
                  i === current ? 'bg-emerald-700/70 text-white' : 'text-neutral-300'
                }`}
              >
                <div className="text-xs opacity-80">{i === current ? '▶ 击球中' : '等待'}</div>
                <div className="font-semibold">{name}</div>
                <div className="text-xs">比分 {match.engine.score[i]} · {match.engine.shotCount[i]} 杆</div>
              </div>
            ))
          ) : (
            <div className="px-2">
              <div className="font-semibold">{players[0]}</div>
              <div className="text-xs text-neutral-300">
                已打进 {match.engine.score[0]} 颗 · 共 {match.engine.shotCount[0]} 杆
              </div>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex gap-2">
          {isVersus && match.phase !== 'over' && (
            <button
              onClick={concede}
              className="rounded bg-neutral-800/90 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-700"
            >
              认输
            </button>
          )}
          <button
            onClick={quitMatch}
            className="rounded bg-neutral-800/90 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-700"
          >
            退出
          </button>
        </div>
        </div>

        {/* 提示与玩家决策 */}
        <div className="flex flex-col items-center gap-2">
        {observing && (
          <div className="pointer-events-auto rounded-full bg-sky-600/90 px-4 py-1.5 text-xs text-white">
            观察模式：左键拖动平移 · 右键拖动旋转 · 滚轮缩放 · 按 V 返回瞄准（视角保持不变）
          </div>
        )}

        {aimLocked && !observing && !placing && (
          <div className="pointer-events-auto rounded-full bg-amber-600/90 px-4 py-1.5 text-xs text-white">
            瞄准已锁定：鼠标不再改变方向 · ← → 微调（Shift 加大步长）· 点击台面或按 L 解锁
          </div>
        )}

        {placing && (
          <div className="pointer-events-auto rounded-full bg-amber-600/90 px-4 py-1.5 text-xs text-white">
            {observing
              ? '自由球：先按 V 返回瞄准，再点击台面摆放母球'
              : match.ballInHand === 'behindHeadString'
                ? '线后自由球：点击台面把母球放到开球线之后'
                : match.ballInHand === 'inD'
                  ? '手中球：点击台面把母球放到 D 区内'
                  : '自由球：点击台面任意位置摆放母球'}
          </div>
        )}

        {decision && (
          <div className="pointer-events-auto max-w-md rounded-lg border border-neutral-700 bg-neutral-900/95 p-4 text-center">
            <div className="mb-3 text-neutral-200">{decision.message}</div>
            {decision.type === 'pushOut' && (
              <div className="flex justify-center gap-2">
                <button
                  onClick={() => resolveDecision({ type: 'pushOut', playSelf: true })}
                  className="rounded bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-500"
                >
                  我来打
                </button>
                <button
                  onClick={() => resolveDecision({ type: 'pushOut', playSelf: false })}
                  className="rounded bg-neutral-700 px-3 py-1.5 text-white hover:bg-neutral-600"
                >
                  让对方打
                </button>
              </div>
            )}
            {decision.type === 'foulAndMiss' && (
              <div className="flex justify-center gap-2">
                <button
                  onClick={() => resolveDecision({ type: 'foulAndMiss', choice: 'play' })}
                  className="rounded bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-500"
                >
                  自己击球
                </button>
                <button
                  onClick={() => resolveDecision({ type: 'foulAndMiss', choice: 'replay' })}
                  className="rounded bg-neutral-700 px-3 py-1.5 text-white hover:bg-neutral-600"
                >
                  要求对方重打
                </button>
              </div>
            )}
            {decision.type === 'freeBall' && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {match
                  .tableSnapshot()
                  .objects.filter((o) => o.id >= 16)
                  .map((o) => (
                    <button
                      key={o.id}
                      onClick={() => nominateFreeBall(o.id)}
                      className="rounded bg-neutral-700 px-2.5 py-1 text-xs text-white hover:bg-neutral-600"
                    >
                      指定 {o.id - 14} 分球
                    </button>
                  ))}
                <button
                  onClick={() => nominateFreeBall(null)}
                  className="rounded bg-neutral-800 px-2.5 py-1 text-xs text-neutral-300 hover:bg-neutral-700"
                >
                  放弃自由球
                </button>
              </div>
            )}
          </div>
        )}

        {message && (
          <div
            data-testid="hud-message"
            className="max-w-2xl rounded-lg bg-neutral-900/85 px-4 py-2 text-center text-neutral-100 backdrop-blur"
          >
            {message}
          </div>
        )}
        </div>
      </div>

      {/* 底部：击球控制 */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          {showPerf && <PerfPanel />}
          <div className="pointer-events-auto rounded-lg bg-neutral-900/80 px-3 py-2 text-xs text-neutral-400 backdrop-blur">
          {observing ? (
            <>
              <div className="text-sky-300">观察模式（鼠标不会改变瞄准方向）</div>
              <div>左键拖动：平移台面 · 右键拖动：旋转</div>
              <div>滚轮：拉近 / 拉远 · V：返回瞄准（视角保持）</div>
            </>
          ) : aimLocked ? (
            <>
              <div className="text-amber-300">瞄准已锁定（鼠标不会改变方向）</div>
              <div>← → 键：微调方向（Shift 加大步长）</div>
              <div>点击台面 / L：解锁 · 空格：击球 · V：观察台面</div>
            </>
          ) : (
            <>
              <div>鼠标移动：瞄准方向（360°）</div>
              <div>点击台面 / L：锁定瞄准，之后用 ← → 微调</div>
              <div>右键拖动：旋转视角 · 滚轮：缩放 · V：观察台面</div>
            </>
          )}
          <div className="mt-1 text-neutral-500">
            方向 <AimReadout />° · 已用时 {fmtDuration(elapsed)}
          </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-end gap-4 rounded-xl bg-neutral-900/85 p-4 backdrop-blur">
          <div>
            <div className="mb-1 text-center text-xs text-neutral-400">击球点</div>
            <TipPad
              tipX={tipX}
              tipY={tipY}
              max={match.spec.physics.cue.maxOffset}
              onChange={setTip}
            />
          </div>

          <div className="flex w-56 flex-col gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-neutral-400">环境</span>
              <select
                data-testid="env-select"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as EnvironmentId)}
                className="flex-1 rounded bg-neutral-800 px-2 py-1 text-neutral-200 outline-none"
              >
                {ENVIRONMENT_IDS.map((id) => (
                  <option key={id} value={id}>
                    {THEMES[id].name}
                  </option>
                ))}
              </select>
              <button
                data-testid="perf-toggle"
                onClick={() => setShowPerf((v) => !v)}
                className={`rounded px-2 py-1 ${
                  showPerf ? 'bg-emerald-700 text-white' : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                }`}
              >
                性能
              </button>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-neutral-300">
                <span>力度</span>
                <span className="font-mono text-base text-white">{power.toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={power}
                onChange={(e) => setPower(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="mt-1 flex justify-between gap-1">
                {[10, 25, 50, 75, 100].map((v) => (
                  <button
                    key={v}
                    onClick={() => setPower(v)}
                    className="rounded bg-neutral-800 px-2 py-0.5 text-[11px] text-neutral-300 hover:bg-neutral-700"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label
                className="flex items-center gap-1.5 text-neutral-300"
                title="母球沿瞄准方向到第一个障碍的参考线"
              >
                <input
                  type="checkbox"
                  checked={aimAssist}
                  onChange={toggleAimAssist}
                  className="accent-emerald-500"
                />
                瞄准线
              </label>
              <label
                className="flex items-center gap-1.5 text-neutral-300"
                title="接触位置（白环）与目标球被撞后的大致方向（黄线）。纯几何参考，不含旋转与后续碰撞"
              >
                <input
                  type="checkbox"
                  checked={aimGuide}
                  onChange={toggleAimGuide}
                  className="accent-emerald-500"
                />
                目标球方向
              </label>
            </div>

            <div className="flex gap-2">
              <button
                onClick={toggleAimLock}
                disabled={match.phase !== 'aiming' || observing || placing}
                className={`flex-1 rounded px-2.5 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:bg-neutral-800 disabled:text-neutral-500 ${
                  aimLocked
                    ? 'bg-amber-600 text-white hover:bg-amber-500'
                    : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                }`}
              >
                {aimLocked ? '已锁定瞄准 (L)' : '锁定瞄准 (L)'}
              </button>
              <button
                onClick={() => setCameraMode(cameraMode === 'overview' ? 'firstPerson' : 'overview')}
                className="rounded bg-neutral-800 px-2.5 py-1.5 text-xs text-neutral-200 hover:bg-neutral-700"
              >
                视角：{cameraMode === 'overview' ? '俯视' : '第一人称'}
              </button>
            </div>

            <div className="flex gap-2">
              <button
                onClick={toggleObserving}
                disabled={match.phase !== 'aiming' && match.phase !== 'simulating'}
                className={`flex-1 rounded px-2.5 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:bg-neutral-800 disabled:text-neutral-500 ${
                  observing
                    ? 'bg-sky-600 text-white hover:bg-sky-500'
                    : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                }`}
              >
                {observing ? '返回瞄准 (V)' : '观察台面 (V)'}
              </button>
              <button
                onClick={resetView}
                disabled={match.phase !== 'aiming' && match.phase !== 'simulating'}
                className="rounded bg-neutral-800 px-2.5 py-1.5 text-xs text-neutral-200 hover:bg-neutral-700 disabled:cursor-not-allowed disabled:text-neutral-500"
              >
                复位视角
              </button>
            </div>

            {match.engine.canPushOut() && match.phase === 'aiming' && (
              <button
                onClick={declarePushOut}
                className="rounded border border-amber-500/60 px-2 py-1 text-xs text-amber-300 hover:bg-amber-500/10"
              >
                声明推杆（Push Out）
              </button>
            )}

            <button
              onClick={requestShot}
              disabled={!canShoot}
              className="rounded-lg bg-emerald-600 py-3 text-base font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400"
            >
              击 球
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
