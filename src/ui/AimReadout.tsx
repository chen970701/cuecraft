import { useEffect, useRef } from 'react';
import { liveRefs } from '@/state/store';

/**
 * 实时显示当前瞄准方向（度，0–360）。
 * 瞄准角是高频可变数据，用 requestAnimationFrame 直接写 DOM，避免每帧触发重渲染。
 */
export function AimReadout() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const loop = (): void => {
      const deg = ((((liveRefs.aimAngle * 180) / Math.PI) % 360) + 360) % 360;
      if (ref.current) ref.current.textContent = deg.toFixed(2);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <span ref={ref} data-testid="aim-angle" className="font-mono text-neutral-200">
      0.00
    </span>
  );
}
