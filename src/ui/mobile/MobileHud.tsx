import { useEffect, useRef, useState } from 'react';
import type { Match } from '@/core/game/match';
import { ENVIRONMENT_IDS, THEMES } from '@/render/environments/themes';
import type { EnvironmentId } from '@/render/environments/types';
import { liveRefs, useApp } from '@/state/store';
import { AimReadout } from '../AimReadout';
import { PerfPanel } from '../PerfPanel';
import { TIP_PRESETS, TipPad } from '../TipPad';

const fmtDuration = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** 瞄准微调按钮：轻点一步，长按连续微调（与键盘 ← → 完全相同的角度数据） */
function NudgeButton({
  dir,
  step,
  label,
  testId,
}: {
  dir: 1 | -1;
  step: number;
  label: string;
  testId: string;
}) {
  const timer = useRef<number | null>(null);
  const interval = useRef<number | null>(null);
  const stop = (): void => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (interval.current !== null) window.clearInterval(interval.current);
    timer.current = null;
    interval.current = null;
  };
  useEffect(() => () => stop(), []);
  const apply = (): void => {
    liveRefs.aimAngle += dir * step;
  };

  return (
    <button
      data-testid={testId}
      onPointerDown={(e) => {
        e.preventDefault();
        apply();
        timer.current = window.setTimeout(() => {
          interval.current = window.setInterval(apply, 70);
        }, 320);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      className="h-10 min-w-11 touch-none rounded-lg bg-neutral-800 text-lg font-medium text-neutral-100 active:bg-neutral-600"
    >
      {label}
    </button>
  );
}

/** 移动端专用 HUD：信息在上、控制在下，中间整块留给球桌 */
export function MobileHud({ match }: { match: Match }) {
  const revision = useApp((s) => s.revision);
  const power = useApp((s) => s.power);
  const tipX = useApp((s) => s.tipX);
  const tipY = useApp((s) => s.tipY);
  const cameraMode = useApp((s) => s.cameraMode);
  const observing = useApp((s) => s.observing);
  const environment = useApp((s) => s.environment);
  const aimLocked = useApp((s) => s.aimLocked);
  const aimAssist = useApp((s) => s.aimAssist);
  const aimGuide = useApp((s) => s.aimGuide);
  const message = useApp((s) => s.message);
  const placing = useApp((s) => s.placing);
  const decision = useApp((s) => s.decision);
  const setPower = useApp((s) => s.setPower);
  const setTip = useApp((s) => s.setTip);
  const setCameraMode = useApp((s) => s.setCameraMode);
  const setEnvironment = useApp((s) => s.setEnvironment);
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

  const [more, setMore] = useState(false);
  const [showPerf, setShowPerf] = useState(false);
  const [fine, setFine] = useState(true);
  void revision;

  const isVersus = match.config.mode === 'versus';
  const current = match.currentPlayer;
  const placingReady = placing
    ? match.canPlaceCueBall(match.cueBall.x, match.cueBall.y)
    : true;
  const canShoot = match.phase === 'aiming' && placingReady && !liveRefs.strike && !observing;
  const objective = match.objective();
  const step = fine ? 0.002 : 0.02;
  const aimDisabled = match.phase !== 'aiming' || observing || placing || !!liveRefs.strike;

  const btn = 'rounded-lg bg-neutral-800 px-2.5 py-2 text-xs text-neutral-200 active:bg-neutral-600 disabled:bg-neutral-800 disabled:text-neutral-500';

  return (
    <div
      data-testid="mobile-hud"
      className="pointer-events-none absolute inset-0 flex flex-col justify-between text-xs"
    >
      {/* 顶部信息区：尽量压扁，不遮挡台面 */}
      <div className="px-2 pt-[calc(env(safe-area-inset-top,0px)+8px)]">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl bg-neutral-900/85 px-3 py-2 backdrop-blur">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[10px] text-neutral-400">
              {match.spec.label} · {isVersus ? '双人对战' : '自由练习'} · {fmtDuration(Date.now() - match.startedAt)}
            </div>
            <div className="truncate text-[13px] font-medium text-neutral-100">{objective}</div>
          </div>
          {isVersus ? (
            <div className="shrink-0 rounded bg-neutral-800/90 px-2 py-1 text-center">
              <div className="text-[10px] text-neutral-400">{match.config.players[current]}</div>
              <div className="font-mono text-sm text-emerald-300">
                {match.engine.score[current]} / {match.engine.score[1 - current]}
              </div>
            </div>
          ) : (
            <div className="shrink-0 rounded bg-neutral-800/90 px-2 py-1 text-center">
              <div className="text-[10px] text-neutral-400">已进 / 杆数</div>
              <div className="font-mono text-sm text-emerald-300">
                {match.engine.score[0]} / {match.engine.shotCount[0]}
              </div>
            </div>
          )}
          <button
            data-testid="mobile-more"
            onClick={() => setMore((v) => !v)}
            className="h-9 w-9 shrink-0 touch-none rounded-lg bg-neutral-800 text-base text-neutral-200 active:bg-neutral-600"
            aria-label="更多设置"
          >
            ⋯
          </button>
        </div>

        <div className="mt-1.5 flex flex-col items-stretch gap-1.5">
          {observing && (
            <div className="pointer-events-auto rounded-lg bg-sky-700/90 px-3 py-1.5 text-center text-[11px] text-white">
              观察模式：单指拖动旋转 · 双指拖动平移 · 双指捏合缩放 · 点「返回瞄准」继续
            </div>
          )}
          {aimLocked && !observing && !placing && (
            <div className="pointer-events-auto rounded-lg bg-amber-700/90 px-3 py-1.5 text-center text-[11px] text-white">
              已锁定方向：用下方 − / ＋ 微调 · 点台面或「锁定」解锁
            </div>
          )}
          {placing && (
            <div className="pointer-events-auto rounded-lg bg-amber-700/90 px-3 py-1.5 text-center text-[11px] text-white">
              {observing
                ? '自由球：先点「返回瞄准」，再点台面摆放母球'
                : match.ballInHand === 'behindHeadString'
                  ? '线后自由球：点台面把母球放到开球线之后'
                  : match.ballInHand === 'inD'
                    ? '手中球：点台面把母球放到 D 区内'
                    : '自由球：点台面任意位置摆放母球'}
            </div>
          )}
          {decision && (
            <div className="pointer-events-auto rounded-xl border border-neutral-700 bg-neutral-900/95 p-2.5">
              <div className="mb-2 text-center text-[11px] text-neutral-200">{decision.message}</div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {decision.type === 'pushOut' && (
                  <>
                    <button onClick={() => resolveDecision({ type: 'pushOut', playSelf: true })} className={btn}>我来打</button>
                    <button onClick={() => resolveDecision({ type: 'pushOut', playSelf: false })} className={btn}>让对方打</button>
                  </>
                )}
                {decision.type === 'foulAndMiss' && (
                  <>
                    <button onClick={() => resolveDecision({ type: 'foulAndMiss', choice: 'play' })} className={btn}>自己击球</button>
                    <button onClick={() => resolveDecision({ type: 'foulAndMiss', choice: 'replay' })} className={btn}>要求重打</button>
                  </>
                )}
                {decision.type === 'freeBall' && (
                  <>
                    {match.tableSnapshot().objects.filter((o) => o.id >= 16).map((o) => (
                      <button key={o.id} onClick={() => nominateFreeBall(o.id)} className={btn}>
                        指定 {o.id - 14} 分球
                      </button>
                    ))}
                    <button onClick={() => nominateFreeBall(null)} className={btn}>放弃</button>
                  </>
                )}
              </div>
            </div>
          )}
          {message && (
            <div data-testid="hud-message" className="pointer-events-auto rounded-lg bg-neutral-900/85 px-3 py-1.5 text-center text-[11px] text-neutral-100 backdrop-blur">
              {message}
            </div>
          )}
        </div>
      </div>

      {/* 底部控制坞 */}
      <div className="px-2 pb-[calc(env(safe-area-inset-bottom,0px)+8px)]">
        {more && (
          <div className="pointer-events-auto mb-2 max-h-[42vh] overflow-y-auto rounded-xl bg-neutral-900/95 p-3 backdrop-blur">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-medium text-neutral-200">更多设置</span>
              <button onClick={() => setMore(false)} className={btn}>收起</button>
            </div>
            <div className="space-y-2.5">
              <label className="flex items-center gap-2 text-neutral-300">
                <span className="w-12 shrink-0 text-neutral-400">环境</span>
                <select
                  data-testid="mobile-env-select"
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value as EnvironmentId)}
                  className="min-w-0 flex-1 rounded bg-neutral-800 px-2 py-1.5 text-neutral-200 outline-none"
                >
                  {ENVIRONMENT_IDS.map((id) => (
                    <option key={id} value={id}>{THEMES[id].name}</option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={toggleAimAssist} className={`${btn} ${aimAssist ? '!bg-emerald-700 !text-white' : ''}`}>瞄准线</button>
                <button onClick={toggleAimGuide} className={`${btn} ${aimGuide ? '!bg-emerald-700 !text-white' : ''}`}>目标球方向</button>
                <button onClick={() => setShowPerf((v) => !v)} className={`${btn} ${showPerf ? '!bg-emerald-700 !text-white' : ''}`}>性能</button>
                <button onClick={() => setCameraMode(cameraMode === 'overview' ? 'firstPerson' : 'overview')} className={btn}>
                  视角：{cameraMode === 'overview' ? '俯视' : '第一人称'}
                </button>
              </div>
              {showPerf && <PerfPanel />}
              <div>
                <div className="mb-1 text-neutral-400">击球点预设</div>
                <div className="flex flex-wrap gap-1.5">
                  {TIP_PRESETS.map((p) => (
                    <button key={p.label} onClick={() => setTip(p.x, p.y)} className={btn}>{p.label}</button>
                  ))}
                </div>
              </div>
              {match.engine.canPushOut() && match.phase === 'aiming' && (
                <button onClick={declarePushOut} className={`${btn} w-full !text-amber-300`}>声明推杆（Push Out）</button>
              )}
              <div className="flex gap-1.5">
                {isVersus && match.phase !== 'over' && (
                  <button onClick={concede} className={`${btn} flex-1 !text-red-300`}>认输</button>
                )}
                <button onClick={quitMatch} className={`${btn} flex-1`}>退出比赛</button>
              </div>
            </div>
          </div>
        )}

        <div className="pointer-events-auto rounded-2xl bg-neutral-900/92 p-2.5 backdrop-blur">
          <div className="flex items-center gap-1.5">
            <button
              data-testid="mobile-observe"
              onClick={toggleObserving}
              disabled={match.phase !== 'aiming' && match.phase !== 'simulating'}
              className={`h-10 flex-1 touch-none rounded-lg text-xs font-medium active:opacity-70 disabled:bg-neutral-800 disabled:text-neutral-500 ${
                observing ? 'bg-sky-600 text-white' : 'bg-neutral-800 text-neutral-200'
              }`}
            >
              {observing ? '返回瞄准' : '观察台面'}
            </button>
            <button
              data-testid="mobile-lock"
              onClick={toggleAimLock}
              disabled={aimDisabled}
              className={`h-10 flex-1 touch-none rounded-lg text-xs font-medium active:opacity-70 disabled:bg-neutral-800 disabled:text-neutral-500 ${
                aimLocked ? 'bg-amber-600 text-white' : 'bg-neutral-800 text-neutral-200'
              }`}
            >
              {aimLocked ? '已锁定' : '锁定方向'}
            </button>
            <NudgeButton dir={-1} step={step} label="−" testId="mobile-aim-left" />
            <NudgeButton dir={1} step={step} label="＋" testId="mobile-aim-right" />
            <button
              data-testid="mobile-step"
              onClick={() => setFine((v) => !v)}
              className="h-10 touch-none rounded-lg bg-neutral-800 px-2 text-[10px] text-neutral-300 active:bg-neutral-600"
            >
              {fine ? '0.002' : '0.02'}
            </button>
            <button
              data-testid="mobile-reset-view"
              onClick={resetView}
              disabled={match.phase !== 'aiming' && match.phase !== 'simulating'}
              className="h-10 touch-none rounded-lg bg-neutral-800 px-2.5 text-xs text-neutral-300 active:bg-neutral-600 disabled:text-neutral-500"
            >
              复位
            </button>
          </div>

          <div className="mt-2 flex items-end gap-2.5">
            <div className="shrink-0">
              <div className="mb-1 text-center text-[10px] text-neutral-400">击球点</div>
              <TipPad
                tipX={tipX}
                tipY={tipY}
                max={match.spec.physics.cue.maxOffset}
                onChange={setTip}
                compact
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-neutral-400">力度</span>
                <span className="font-mono text-base text-white">{power.toFixed(0)}%</span>
              </div>
              <input
                data-testid="mobile-power"
                type="range"
                min={0}
                max={100}
                step={1}
                value={power}
                onChange={(e) => setPower(Number(e.target.value))}
                className="w-full touch-none accent-emerald-500"
              />
              <div className="mt-1 flex justify-between gap-1">
                {[10, 25, 50, 75, 100].map((v) => (
                  <button key={v} onClick={() => setPower(v)} className="flex-1 rounded bg-neutral-800 py-1 text-[10px] text-neutral-300 active:bg-neutral-600">
                    {v}
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-neutral-500">
                <span>方向 <AimReadout />°</span>
                <span>单指瞄准 · 双指缩放</span>
              </div>
              <button
                data-testid="mobile-shoot"
                onClick={requestShot}
                disabled={!canShoot}
                className="mt-1.5 h-12 w-full touch-none rounded-xl bg-emerald-600 text-base font-semibold text-white active:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400"
              >
                击 球
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
