import { useEffect } from 'react';
import { sound } from '@/audio/sound';
import { Scene } from '@/render/Scene';
import { liveRefs, useApp } from '@/state/store';
import { Hud } from './Hud';
import { MobileHud } from './mobile/MobileHud';
import { useMobile } from './mobile/useMobile';

export function GameView() {
  const match = useApp((s) => s.match);
  const requestShot = useApp((s) => s.requestShot);
  const toggleObserving = useApp((s) => s.toggleObserving);
  const toggleAimLock = useApp((s) => s.toggleAimLock);
  const resetView = useApp((s) => s.resetView);
  const mobile = useMobile();

  useEffect(() => {
    sound.unlock();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!match) return;
      const canAim = match.phase === 'aiming' && !liveRefs.strike;
      // 视角操作：瞄准阶段与球滚动期间（观察模式）都可用
      const canView =
        (match.phase === 'aiming' || match.phase === 'simulating') && !liveRefs.strike;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        // 方向键微调：默认 0.002 rad（约 0.11°），按住 Shift 加大步长
        if (!canAim) return;
        const step = e.shiftKey ? 0.02 : 0.002;
        liveRefs.aimAngle += e.key === 'ArrowLeft' ? step : -step;
      } else if (e.key === 'v' || e.key === 'V') {
        if (canView) toggleObserving();
      } else if (e.key === 'l' || e.key === 'L') {
        if (canAim) toggleAimLock();
      } else if (e.key === 'r' || e.key === 'R') {
        if (canView) resetView();
      } else if (e.code === 'Space') {
        e.preventDefault();
        requestShot();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [match, requestShot, toggleObserving, toggleAimLock, resetView]);

  if (!match) return null;

  return (
    <div className="relative h-full w-full">
      <Scene match={match} mobile={mobile} />
      {/* 画面暗角：把视线收向球桌，营造电影感（纯 CSS，不影响 3D 渲染与物理） */}
      <div className="vignette pointer-events-none absolute inset-0" />
      {/* 桌面端与移动端是两套独立布局，但共用同一个 Match、同一套 store 动作 */}
      {mobile ? <MobileHud match={match} /> : <Hud match={match} />}
    </div>
  );
}
