import * as THREE from 'three';
import type { BallMeta } from '../core/specs/balls';
import type { GameType } from '../core/specs/tables';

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
