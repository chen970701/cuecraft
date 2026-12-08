import type { CueParams, PhysicsParams } from './params';

export interface ShotIntent {
  /** 瞄准方向（弧度，0 指向 +x，逆时针为正） */
  angle: number;
  /** 力度 0 ~ 100 */
  power: number;
  /** 击球点水平偏移，单位为球半径；> 0 表示击球点位于球心右侧（右塞） */
  tipX: number;
  /** 击球点垂直偏移，单位为球半径；> 0 表示击球点高于球心（高杆） */
  tipY: number;
}

export interface CueImpact {
  tipSpeed: number;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  wz: number;
  /** 击球点超出有效范围（滑杆） */
  miscue: boolean;
}

/** 力度（0~100%）→ 杆头速度（m/s） */
export function powerToTipSpeed(power: number, cue: CueParams): number {
  const clamped = Math.min(100, Math.max(0, power));
  const t = Math.pow(clamped / 100, cue.powerGamma);
  return cue.tipSpeedMin + (cue.tipSpeedMax - cue.tipSpeedMin) * t;
}

/**
 * 球杆冲击模型（刚体瞬时冲量）：
 *   接触点相对球心 r = −s·d̂ + b·ẑ + a·right，其中 s = √(1 − a² − b²)
 *   冲量 J = V / (1/M + 1/m + (5/2m)(a² + b²))
 *   ⇒ 线速度 v = V / (1 + m/M + 2.5(a² + b²))
 *   ⇒ 角速度 ω = (5v / 2R)·(a·ẑ − b·right)
 * 由此：b = +0.4R 时恰好得到纯滚动；b < 0 为低杆（后旋）；a ≠ 0 为侧旋。
 */
export function computeCueImpact(intent: ShotIntent, p: PhysicsParams): CueImpact {
  const cue = p.cue;
  const tipSpeed = powerToTipSpeed(intent.power, cue);
  const a = intent.tipX;
  const b = intent.tipY;
  const offset = Math.hypot(a, b);
  const miscue = offset > cue.maxOffset;

  // 滑杆时按最大有效偏移计算，避免产生非物理的极端旋转
  const scale = miscue ? cue.maxOffset / offset : 1;
  const aa = a * scale;
  const bb = b * scale;

  const R = p.ballRadius;
  const v = tipSpeed / (1 + p.ballMass / cue.effectiveMass + 2.5 * (aa * aa + bb * bb));

  const dx = Math.cos(intent.angle);
  const dy = Math.sin(intent.angle);
  // 击球者视角的右侧：right = d̂ × ẑ（x 向前、z 向上时 +y 为左侧）
  const rx = dy;
  const ry = -dx;

  const k = (5 * v) / (2 * R);

  return {
    tipSpeed,
    vx: dx * v,
    vy: dy * v,
    // ω = (5v / 2R)·(a·ẑ − b·right)
    wx: -k * bb * rx,
    wy: -k * bb * ry,
    wz: k * aa,
    miscue,
  };
}
