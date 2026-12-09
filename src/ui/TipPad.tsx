import { useRef } from 'react';

interface Props {
  tipX: number;
  tipY: number;
  max: number;
  onChange: (x: number, y: number) => void;
  /** 移动端紧凑尺寸：更大的触控圆面、隐藏预设按钮（预设放到「更多」面板） */
  compact?: boolean;
}

export const TIP_PRESETS: { label: string; x: number; y: number }[] = [
  { label: '中心', x: 0, y: 0 },
  { label: '高杆', x: 0, y: 0.55 },
  { label: '低杆', x: 0, y: -0.55 },
  { label: '左塞', x: -0.55, y: 0 },
  { label: '右塞', x: 0.55, y: 0 },
];

/** 白球击球点控制器：在有效范围内自由选择任意击球点 */
export function TipPad({ tipX, tipY, max, onChange, compact = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  const update = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const r = rect.width / 2;
    let x = (clientX - (rect.left + r)) / r;
    let y = -(clientY - (rect.top + r)) / r;
    const len = Math.hypot(x, y);
    if (len > max) {
      x = (x / len) * max;
      y = (y / len) * max;
    }
    onChange(x, y);
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        ref={ref}
        className={`relative cursor-crosshair rounded-full border border-neutral-500 bg-gradient-to-br from-neutral-100 to-neutral-300 shadow-inner ${
          compact ? 'h-[86px] w-[86px] touch-none' : 'h-32 w-32'
        }`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          update(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch' || e.buttons === 1) update(e.clientX, e.clientY);
        }}
      >
        <div className="absolute inset-2 rounded-full border border-dashed border-neutral-400/70" />
        <div
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-red-600 shadow"
          style={{
            left: `${50 + (tipX / 1) * 50}%`,
            top: `${50 - (tipY / 1) * 50}%`,
          }}
        />
      </div>
      {!compact && (
        <>
          <div className="text-[11px] text-neutral-400">
            偏移 {tipX.toFixed(2)} / {tipY.toFixed(2)}
          </div>
          <div className="flex flex-wrap justify-center gap-1">
            {TIP_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => onChange(p.x, p.y)}
                className="rounded bg-neutral-800 px-2 py-0.5 text-[11px] text-neutral-200 hover:bg-neutral-700"
              >
                {p.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
