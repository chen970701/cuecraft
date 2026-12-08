import * as THREE from 'three';
import type { BallMeta } from '../core/specs/balls';
import type { GameSpec, GameType } from '../core/specs/tables';

/**
 * 用 Canvas 生成球体贴图。
 * - 美式球：全色球为纯色 + 号码圆；花色球为白底 + 色带 + 号码圆；
 * - 斯诺克球：纯色，无号码；
 * - 母球：白色，带两个小红点，便于观察旋转。
 */
export function makeBallTexture(meta: BallMeta, game: GameType): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  if (meta.id === 0) {
    ctx.fillStyle = '#f8f6ee';
    ctx.fillRect(0, 0, W, H);
    if (game !== 'snooker') {
      ctx.fillStyle = '#c8102e';
      for (const cx of [W * 0.25, W * 0.75]) {
        ctx.beginPath();
        ctx.arc(cx, H / 2, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (game === 'snooker') {
    ctx.fillStyle = meta.color;
    ctx.fillRect(0, 0, W, H);
  } else {
    if (meta.striped) {
      ctx.fillStyle = '#f6f4ec';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = meta.color;
      ctx.fillRect(0, H * 0.24, W, H * 0.52);
    } else {
      ctx.fillStyle = meta.color;
      ctx.fillRect(0, 0, W, H);
    }
    // 号码圆（前后各一个，保证从任意方向都能看到）
    for (const cx of [W * 0.25, W * 0.75]) {
      ctx.fillStyle = '#f6f4ec';
      ctx.beginPath();
      ctx.arc(cx, H / 2, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.font = 'bold 58px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.label, cx, H / 2 + 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** 线性同余伪随机（固定种子），保证台呢纹理每次生成完全一致 */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * 台呢贴图：底色 + 细颗粒绒面噪点 + 台面标记线（开球线 / D 区 / 置球点）。
 * 贴图覆盖范围为台呢整个平面（含库边下方），halfL/halfW 为该平面的半长半宽。
 */
export function makeFeltTexture(spec: GameSpec, halfL: number, halfW: number): THREE.CanvasTexture {
  const CW = 2048;
  const CH = Math.round((CW * halfW) / halfL);
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d')!;

  // 底色
  const base = new THREE.Color('#1c6b47');
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, CW, CH);

  // 绒面颗粒：逐像素叠加固定种子的细微明暗变化
  const img = ctx.getImageData(0, 0, CW, CH);
  const data = img.data;
  const rnd = lcg(20240607);
  for (let i = 0; i < data.length; i += 4) {
    const n = (rnd() - 0.5) * 16;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // 物理坐标 → 画布像素（画布顶部对应 +y 侧）
  const px = (x: number): number => ((x + halfL) / (2 * halfL)) * CW;
  const py = (y: number): number => ((halfW - y) / (2 * halfW)) * CH;
  const sx = CW / (2 * halfL);
  const sy = CH / (2 * halfW);

  const line = (x1: number, y1: number, x2: number, y2: number, w = 0.0022): void => {
    ctx.strokeStyle = 'rgba(232, 240, 232, 0.34)';
    ctx.lineWidth = Math.max(1.4, w * sx);
    ctx.beginPath();
    ctx.moveTo(px(x1), py(y1));
    ctx.lineTo(px(x2), py(y2));
    ctx.stroke();
  };
  const dot = (x: number, y: number, r = 0.004): void => {
    ctx.fillStyle = 'rgba(232, 240, 232, 0.5)';
    ctx.beginPath();
    ctx.ellipse(px(x), py(y), r * sx, r * sy, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const playHalfW = spec.dimensions.width / 2;
  const playHalfL = spec.dimensions.length / 2;

  // 开球线（贯穿台面宽度）
  line(spec.headStringX, -playHalfW, spec.headStringX, playHalfW);

  if (spec.snooker) {
    const { baulkLineX, dRadius, spots } = spec.snooker;
    // D 区：以棕球点为圆心、向底库一侧的半圆
    ctx.strokeStyle = 'rgba(232, 240, 232, 0.34)';
    ctx.lineWidth = Math.max(1.4, 0.0022 * sx);
    ctx.beginPath();
    // 画布 y 轴向下，物理 y 向上：canvas 角度方向与物理相反
    ctx.ellipse(px(baulkLineX), py(0), dRadius * sx, dRadius * sy, 0, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    for (const p of Object.values(spots)) dot(p.x, p.y, 0.0035);
  } else {
    dot(spec.footSpotX, 0, 0.004);
  }
  // 中点标记
  dot(0, 0, 0.0025);
  void playHalfL;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
