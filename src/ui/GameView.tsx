import { useEffect } from 'react';
import { sound } from '@/audio/sound';
import { Scene } from '@/render/Scene';
import { liveRefs, useApp } from '@/state/store';
import { Hud } from './Hud';

export function GameView() {
  const match = useApp((s) => s.match);
  const requestShot = useApp((s) => s.requestShot);
  const toggleObserving = useApp((s) => s.toggleObserving);
  const resetView = useApp((s) => s.resetView);

  useEffect(() => {
    sound.unlock();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!match) return;
      if (e.key === 'ArrowLeft') liveRefs.aimAngle += 0.002;
      else if (e.key === 'ArrowRight') liveRefs.aimAngle -= 0.002;
      else if (e.key === 'v' || e.key === 'V') {
        if (match.phase === 'aiming' && !liveRefs.strike) toggleObserving();
      } else if (e.key === 'r' || e.key === 'R') {
        if (match.phase === 'aiming' && !liveRefs.strike) resetView();
      } else if (e.code === 'Space') {
        e.preventDefault();
        requestShot();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [match, requestShot, toggleObserving, resetView]);

  if (!match) return null;

  return (
    <div className="relative h-full w-full">
      <Scene match={match} />
      <Hud match={match} />
    </div>
  );
}
