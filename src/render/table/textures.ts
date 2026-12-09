import * as THREE from 'three';
import type { GameSpec } from '../../core/specs/tables';

/**
 * 球桌专用 PBR 贴图（全部 Canvas 程序化生成，无外部资源）。
 *
 * - 胡桃木：颜色 + 粗糙度 + 法线（同一张高度场派生，保证纹理对齐）
 * - 台呢：整台颜色（含开球线 / D 区 / 置球点）+ 可平铺的短纤维法线
 * - 皮革（袋口内衬）、拉丝金属（角件 / 铆钉）
 *
 * 贴图尺寸控制在 2048 以内，且只有球桌使用 2048 的台呢颜色图，
 * 其余均在 1024 以内，避免对显存提出过高要求。
 */

/** 线性同余伪随机（固定种子），保证每次生成的贴图完全一致 */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** 周期值噪声（可无缝平铺）：晶格大小 period，返回 [0,1] */
function tileNoise(period: number, seed: number): (x: number, y: number) => number {
  const rnd = lcg(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = smooth(x - xi);
    const fy = smooth(y - yi);
    const x0 = ((xi % period) + period) % period;
    const y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = grid[y0 * period + x0];
    const b = grid[y0 * period + x1];
    const c = grid[y1 * period + x0];
    const d = grid[y1 * period + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/** 由高度场生成切线空间法线贴图（可平铺：采样按环绕处理） */
function heightToNormal(height: Float32Array, w: number, h: number, strength: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (height[y * w + xp] - height[y * w + xm]) * strength;
      const dy = (height[yp * w + x] - height[ym * w + x]) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function finish(
  canvas: HTMLCanvasElement,
  opts: { srgb?: boolean; repeat?: [number, number]; anisotropy?: number } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = opts.anisotropy ?? 8;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  return tex;
}

/* ------------------------------------------------------------------ 胡桃木 */

export interface WoodTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

/**
 * 深色胡桃木：木纹沿 U 方向延伸。
 * 颜色图 1024×512，粗糙度与法线 512×256（三者由同一高度场派生，纹理严格对齐）。
 */
export function makeWalnutTextures(): WoodTextureSet {
  const W = 1024;
  const H = 512;
  const warpA = tileNoise(8, 9101);
  const warpB = tileNoise(16, 9102);
  const streak = tileNoise(64, 9103);
  const fine = tileNoise(128, 9104);
  const pores = lcg(9105);

  const height = new Float32Array(W * H);
  const [colorCanvas, colorCtx] = makeCanvas(W, H);
  const colorImg = colorCtx.createImageData(W, H);
  const cd = colorImg.data;

  // 深胡桃木色板：深色孔隙 / 基色 / 浅色纹理
  const dark = [38, 22, 13];
  const base = [66, 40, 23];
  const light = [96, 62, 37];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      // 大尺度弯曲：让年轮呈"山形"流动
      const warp = (warpA(u * 6, v * 6) - 0.5) * 60 + (warpB(u * 12, v * 12) - 0.5) * 22;
      const ring =
        Math.sin((y + warp) * 0.09) * 0.6 + Math.sin((y + warp * 0.6) * 0.23 + 1.7) * 0.4;
      // 沿纹理方向拉长的细丝
      const s = streak(u * 64, v * 256);
      const f = fine(u * 128, v * 128);
      let t = 0.5 + 0.2 * ring + 0.26 * (s - 0.5) + 0.16 * (f - 0.5);
      t = clamp01(t);
      height[y * W + x] = t;
      const i = (y * W + x) * 4;
      const k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      const a = t < 0.5 ? dark : base;
      const b = t < 0.5 ? base : light;
      cd[i] = Math.round(a[0] + (b[0] - a[0]) * k);
      cd[i + 1] = Math.round(a[1] + (b[1] - a[1]) * k);
      cd[i + 2] = Math.round(a[2] + (b[2] - a[2]) * k);
      cd[i + 3] = 255;
    }
  }
  colorCtx.putImageData(colorImg, 0, 0);

  // 导管孔：沿纹理方向的短暗线（真实硬木的标志性细节）
  for (let n = 0; n < 2200; n++) {
    const x = pores() * W;
    const y = pores() * H;
    const len = 5 + pores() * 22;
    const alpha = 0.1 + pores() * 0.22;
    colorCtx.fillStyle = `rgba(14, 8, 4, ${alpha.toFixed(3)})`;
    colorCtx.fillRect(x, y, len, 1 + pores() * 0.8);
    const hx = Math.min(W - 1, Math.round(x));
    const hy = Math.min(H - 1, Math.round(y));
    for (let k = 0; k < Math.round(len); k++) {
      const xi = (hx + k) % W;
      height[hy * W + xi] -= 0.35;
    }
  }

  // 粗糙度：木纹深处与孔隙更粗糙，浅色纹理更细腻 → 反射随纹理变化，避免塑料感
  const RW = 512;
  const RH = 256;
  const [roughCanvas, roughCtx] = makeCanvas(RW, RH);
  const roughImg = roughCtx.createImageData(RW, RH);
  const rd = roughImg.data;
  for (let y = 0; y < RH; y++) {
    for (let x = 0; x < RW; x++) {
      const h = height[Math.min(H - 1, y * 2) * W + Math.min(W - 1, x * 2)];
      const r = clamp01(0.62 - 0.26 * h);
      const i = (y * RW + x) * 4;
      const g = Math.round(r * 255);
      rd[i] = g;
      rd[i + 1] = g;
      rd[i + 2] = g;
      rd[i + 3] = 255;
    }
  }
  roughCtx.putImageData(roughImg, 0, 0);

  const normalCanvas = heightToNormal(height, W, H, 2.2);

  return {
    map: finish(colorCanvas, { anisotropy: 8 }),
    roughnessMap: finish(roughCanvas, { srgb: false, anisotropy: 4 }),
    normalMap: finish(normalCanvas, { srgb: false, anisotropy: 4 }),
  };
}

/* ------------------------------------------------------------------ 台呢 */

export interface FeltTextureSet {
  /** 覆盖整张台呢的颜色图（含开球线 / D 区 / 置球点） */
  map: THREE.CanvasTexture;
  /** 可平铺的短纤维法线贴图（近距离观察时的绒面细节） */
  normalMap: THREE.CanvasTexture;
  /** 可平铺的绒面颜色（库边、袋口喉部等非整台区域使用） */
  tileMap: THREE.CanvasTexture;
}

/** 台呢基色（比赛级偏蓝的绿） */
export const FELT_BASE = '#1a6a48';

/**
 * 台呢：
 * - 颜色图覆盖整张台呢（halfL × halfW 为该平面半长半宽），带大尺度绒向深浅与细颗粒；
 * - 纤维法线可平铺，配合高重复次数让近景仍有绒面细节；
 * - 标记线画在颜色图上，位置与物理规格一致。
 */
export function makeFeltTextures(spec: GameSpec, halfL: number, halfW: number): FeltTextureSet {
  const CW = 2048;
  const CH = Math.round((CW * halfW) / halfL);
  const [canvas, ctx] = makeCanvas(CW, CH);
  const base = new THREE.Color(FELT_BASE);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, CW, CH);

  const img = ctx.getImageData(0, 0, CW, CH);
  const data = img.data;
  const rnd = lcg(20240607);
  const mottling = tileNoise(16, 3301);
  const nap = tileNoise(64, 3302);
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      // 大尺度绒向深浅 + 沿刷毛方向的细微条带 + 逐像素纤维颗粒
      const m = (mottling((x / CW) * 16, (y / CH) * 8) - 0.5) * 14;
      const n = (nap((x / CW) * 64, (y / CH) * 128) - 0.5) * 9;
      const g = (rnd() - 0.5) * 13;
      const d = m + n + g;
      const i = (y * CW + x) * 4;
      data[i] = Math.max(0, Math.min(255, data[i] + d * 0.82));
      data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + d));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + d * 0.88));
    }
  }
  ctx.putImageData(img, 0, 0);

  // 物理坐标 → 画布像素（画布顶部对应 +y 侧）
  const px = (x: number): number => ((x + halfL) / (2 * halfL)) * CW;
  const py = (y: number): number => ((halfW - y) / (2 * halfW)) * CH;
  const sx = CW / (2 * halfL);
  const sy = CH / (2 * halfW);

  const line = (x1: number, y1: number, x2: number, y2: number, w = 0.0022): void => {
    ctx.strokeStyle = 'rgba(226, 238, 228, 0.30)';
    ctx.lineWidth = Math.max(1.4, w * sx);
    ctx.beginPath();
    ctx.moveTo(px(x1), py(y1));
    ctx.lineTo(px(x2), py(y2));
    ctx.stroke();
  };
  const dot = (x: number, y: number, r = 0.004): void => {
    ctx.fillStyle = 'rgba(226, 238, 228, 0.42)';
    ctx.beginPath();
    ctx.ellipse(px(x), py(y), r * sx, r * sy, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const playHalfW = spec.dimensions.width / 2;
  // 开球线（贯穿台面宽度）
  line(spec.headStringX, -playHalfW, spec.headStringX, playHalfW);

  if (spec.snooker) {
    const { baulkLineX, dRadius, spots } = spec.snooker;
    ctx.strokeStyle = 'rgba(226, 238, 228, 0.30)';
    ctx.lineWidth = Math.max(1.4, 0.0022 * sx);
    ctx.beginPath();
    // 画布 y 轴向下，物理 y 向上：canvas 角度方向与物理相反
    ctx.ellipse(px(baulkLineX), py(0), dRadius * sx, dRadius * sy, 0, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    for (const p of Object.values(spots)) dot(p.x, p.y, 0.0035);
  } else {
    dot(spec.footSpotX, 0, 0.004);
  }
  dot(0, 0, 0.0025);

  // 短纤维法线：各向异性的细碎起伏 + 逐像素颗粒
  const NS = 512;
  const height = new Float32Array(NS * NS);
  const fibA = tileNoise(64, 4401);
  const fibB = tileNoise(128, 4402);
  const frnd = lcg(4403);
  for (let y = 0; y < NS; y++) {
    for (let x = 0; x < NS; x++) {
      const u = x / NS;
      const v = y / NS;
      const a = fibA(u * 64, v * 128);
      const b = fibB(u * 128, v * 64);
      height[y * NS + x] = 0.45 * a + 0.35 * b + 0.2 * frnd();
    }
  }
  const normalCanvas = heightToNormal(height, NS, NS, 3.2);

  // 可平铺的绒面颜色（库边等小面积区域使用）
  const TS = 256;
  const [tileCanvas, tileCtx] = makeCanvas(TS, TS);
  const tileImg = tileCtx.createImageData(TS, TS);
  const td = tileImg.data;
  const tn = tileNoise(32, 5501);
  const trnd = lcg(5502);
  const r0 = base.r * 255;
  const g0 = base.g * 255;
  const b0 = base.b * 255;
  for (let y = 0; y < TS; y++) {
    for (let x = 0; x < TS; x++) {
      const d = (tn((x / TS) * 32, (y / TS) * 64) - 0.5) * 12 + (trnd() - 0.5) * 12;
      const i = (y * TS + x) * 4;
      td[i] = Math.max(0, Math.min(255, r0 + d * 0.82));
      td[i + 1] = Math.max(0, Math.min(255, g0 + d));
      td[i + 2] = Math.max(0, Math.min(255, b0 + d * 0.88));
      td[i + 3] = 255;
    }
  }
  tileCtx.putImageData(tileImg, 0, 0);

  return {
    map: finish(canvas, { anisotropy: 8 }),
    normalMap: finish(normalCanvas, { srgb: false, repeat: [1, 1], anisotropy: 8 }),
    tileMap: finish(tileCanvas, { repeat: [1, 1], anisotropy: 4 }),
  };
}

/* ------------------------------------------------------------------ 皮革 / 金属 */

/** 袋口内衬皮革：深色 + 细密皮纹 */
export function makeLeatherTexture(): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const n = tileNoise(48, 6601);
  const rnd = lcg(6602);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = n((x / S) * 48, (y / S) * 48);
      const g = 0.5 * v + 0.5 * rnd();
      const i = (y * S + x) * 4;
      d[i] = Math.round(24 + g * 20);
      d[i + 1] = Math.round(17 + g * 14);
      d[i + 2] = Math.round(13 + g * 10);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(canvas, { repeat: [3, 2], anisotropy: 4 });
}

/** 拉丝金属粗糙度：沿 U 方向的细密拉丝 */
export function makeBrushedRoughness(): THREE.CanvasTexture {
  const S = 256;
  const [canvas, ctx] = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const n = tileNoise(128, 7701);
  const rnd = lcg(7702);
  for (let y = 0; y < S; y++) {
    const row = rnd();
    for (let x = 0; x < S; x++) {
      const v = 0.55 * n((x / S) * 8, (y / S) * 128) + 0.25 * row + 0.2 * rnd();
      const i = (y * S + x) * 4;
      const g = Math.round(clamp01(0.24 + 0.3 * v) * 255);
      d[i] = g;
      d[i + 1] = g;
      d[i + 2] = g;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(canvas, { srgb: false, repeat: [2, 2], anisotropy: 4 });
}

/**
 * 拉丝金属的法线贴图：沿 U 方向的细密丝纹。
 * 让金属件的高光被拉成细长的丝状反射，而不是一整块均匀的亮面。
 */
export function makeBrushedNormal(): THREE.CanvasTexture {
  const S = 256;
  const height = new Float32Array(S * S);
  const n = tileNoise(128, 7711);
  const rnd = lcg(7712);
  for (let y = 0; y < S; y++) {
    const row = rnd();
    for (let x = 0; x < S; x++) {
      height[y * S + x] = 0.6 * n((x / S) * 6, (y / S) * 128) + 0.4 * row;
    }
  }
  const canvas = heightToNormal(height, S, S, 1.6);
  return finish(canvas, { srgb: false, repeat: [2, 2], anisotropy: 4 });
}

/** 球体与台呢接触处的柔和接触阴影（径向渐变 alpha） */
export function makeContactShadowTexture(): THREE.CanvasTexture {
  const S = 128;
  const [canvas, ctx] = makeCanvas(S, S);
  const grad = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  // 接触点附近最暗，向外快速衰减：既有明确的"落地感"，又不会变成一圈脏边
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
  grad.addColorStop(0.24, 'rgba(0, 0, 0, 0.74)');
  grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.16)');
  grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.05)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
