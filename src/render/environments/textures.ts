import * as THREE from 'three';
import { registerTexture } from './perf';

/**
 * 环境的全部贴图都用 Canvas 程序化生成：
 * - 不依赖任何外部图片资源，没有加载失败风险；
 * - 尺寸控制在 1024 以内，显存占用可预期（见 perf.ts 的登记表）。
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

/** 按比例调整颜色明暗 */
function shade(hex: string, tone: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(tone);
  return `#${c.getHexString()}`;
}

/** 叠加固定种子的细微噪点，增加材质真实感 */
function addNoise(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  rnd: () => number,
): void {
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (rnd() - 0.5) * amount;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function finish(
  canvas: HTMLCanvasElement,
  name: string,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  registerTexture(name, tex);
  return tex;
}

/** 木地板：错缝拼接的长条木板 + 木纹 */
export function makeWoodFloorTexture(name: string, base: string, repeat: [number, number]): THREE.CanvasTexture {
  const S = 1024;
  const [canvas, ctx] = makeCanvas(S, S);
  const rnd = lcg(1101);
  const rows = 8;
  const rowH = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 320;
    while (x < S) {
      const len = 240 + rnd() * 260;
      ctx.fillStyle = shade(base, 0.86 + rnd() * 0.24);
      ctx.fillRect(x, r * rowH, len, rowH);
      ctx.strokeStyle = 'rgba(70, 45, 20, 0.10)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 7; g++) {
        const y = r * rowH + rnd() * rowH;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y + (rnd() - 0.5) * 5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(35, 22, 10, 0.38)';
      ctx.fillRect(x + len - 2, r * rowH, 2, rowH);
      x += len;
    }
    ctx.fillStyle = 'rgba(35, 22, 10, 0.32)';
    ctx.fillRect(0, r * rowH, S, 2);
  }
  addNoise(ctx, S, S, 10, rnd);
  return finish(canvas, name, repeat);
}

/** 地毯：绒面噪点 + 菱形暗纹 */
export function makeCarpetTexture(
  name: string,
  base: string,
  accent: string,
  repeat: [number, number],
): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const rnd = lcg(2203);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  const step = S / 4;
  for (let i = -4; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i * step + S, 0);
    ctx.lineTo(i * step, S);
    ctx.stroke();
  }
  addNoise(ctx, S, S, 18, rnd);
  return finish(canvas, name, repeat);
}

/** 乳胶漆墙面：极轻微的噪点 */
export function makePlasterTexture(name: string, base: string, repeat: [number, number]): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const rnd = lcg(3307);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  addNoise(ctx, S, S, 8, rnd);
  return finish(canvas, name, repeat);
}

/** 木质护墙板：竖向分格 + 沟槽 + 木纹 */
export function makeWoodPanelTexture(
  name: string,
  base: string,
  repeat: [number, number],
): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const rnd = lcg(4409);
  const panels = 4;
  const pw = S / panels;
  for (let p = 0; p < panels; p++) {
    ctx.fillStyle = shade(base, 0.88 + rnd() * 0.2);
    ctx.fillRect(p * pw, 0, pw, S);
    ctx.strokeStyle = 'rgba(20, 10, 4, 0.22)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 10; g++) {
      const x = p * pw + rnd() * pw;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (rnd() - 0.5) * 6, S);
      ctx.stroke();
    }
    // 沟槽
    ctx.fillStyle = 'rgba(8, 4, 2, 0.65)';
    ctx.fillRect(p * pw, 0, 3, S);
    ctx.fillStyle = 'rgba(255, 220, 170, 0.06)';
    ctx.fillRect(p * pw + 3, 0, 2, S);
  }
  // 上下腰线
  ctx.fillStyle = 'rgba(8, 4, 2, 0.5)';
  ctx.fillRect(0, S * 0.02, S, 4);
  ctx.fillRect(0, S * 0.98, S, 4);
  addNoise(ctx, S, S, 8, rnd);
  return finish(canvas, name, repeat);
}

/** 场馆吸音软包 / 幕布：竖向褶皱 */
export function makeFabricTexture(name: string, base: string, repeat: [number, number]): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const rnd = lcg(5501);
  const folds = 8;
  const fw = S / folds;
  for (let f = 0; f < folds; f++) {
    const grad = ctx.createLinearGradient(f * fw, 0, (f + 1) * fw, 0);
    grad.addColorStop(0, shade(base, 0.72));
    grad.addColorStop(0.5, shade(base, 1.08));
    grad.addColorStop(1, shade(base, 0.72));
    ctx.fillStyle = grad;
    ctx.fillRect(f * fw, 0, fw, S);
  }
  addNoise(ctx, S, S, 12, rnd);
  return finish(canvas, name, repeat);
}

/** 吊顶：分格天花板 */
export function makeCeilingTexture(
  name: string,
  base: string,
  line: string,
  repeat: [number, number],
): THREE.CanvasTexture {
  const S = 512;
  const [canvas, ctx] = makeCanvas(S, S);
  const rnd = lcg(6607);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  const n = 4;
  for (let i = 0; i <= n; i++) {
    const p = (i * S) / n;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(S, p);
    ctx.stroke();
  }
  addNoise(ctx, S, S, 6, rnd);
  return finish(canvas, name, repeat);
}

/** 抽象装饰画（不含任何品牌或文字） */
export function makePosterTexture(name: string, variant: number): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  const rnd = lcg(7703 + variant * 31);
  const palettes = [
    ['#16324f', '#f2c14e', '#e8eef5', '#3d7ea6'],
    ['#2b1b17', '#c9a227', '#f0e6d2', '#7a4b3a'],
    ['#101820', '#2ec4b6', '#f5f5f5', '#3a506b'],
  ];
  const [bg, a, b, c] = palettes[variant % palettes.length];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  if (variant % 3 === 0) {
    // 同心圆（母球意象）
    for (let i = 6; i > 0; i--) {
      ctx.fillStyle = i % 2 === 0 ? a : b;
      ctx.beginPath();
      ctx.arc(W * 0.32, H * 0.5, i * 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = c;
    ctx.fillRect(W * 0.58, H * 0.2, W * 0.3, H * 0.08);
    ctx.fillStyle = b;
    ctx.fillRect(W * 0.58, H * 0.4, W * 0.2, H * 0.08);
    ctx.fillStyle = a;
    ctx.fillRect(W * 0.58, H * 0.6, W * 0.26, H * 0.08);
  } else if (variant % 3 === 1) {
    // 三角球堆
    const r = 20;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col <= row; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? a : b;
        ctx.beginPath();
        ctx.arc(W * 0.3 + (col - row / 2) * r * 2.1, H * 0.26 + row * r * 1.8, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = 6;
    ctx.strokeRect(W * 0.6, H * 0.22, W * 0.28, H * 0.56);
  } else {
    // 色块构成
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = [a, b, c][i % 3];
      const w = 40 + rnd() * 90;
      const h = 20 + rnd() * 70;
      ctx.fillRect(rnd() * (W - w), rnd() * (H - h), w, h);
    }
  }
  return finish(canvas, name);
}

/** 屏幕内容：电视（比赛画面意象）或记分屏 */
export function makeScreenTexture(name: string, kind: 'tv' | 'scoreboard'): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const [canvas, ctx] = makeCanvas(W, H);
  if (kind === 'tv') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0d1b24');
    grad.addColorStop(1, '#123a2c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // 台面意象
    ctx.fillStyle = '#1f6f4a';
    ctx.fillRect(W * 0.12, H * 0.34, W * 0.76, H * 0.36);
    ctx.fillStyle = '#6b4226';
    ctx.fillRect(W * 0.1, H * 0.3, W * 0.8, H * 0.06);
    ctx.fillRect(W * 0.1, H * 0.68, W * 0.8, H * 0.06);
    const colors = ['#f5f5f5', '#e0b020', '#c8102e', '#1c6fd0', '#111111'];
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(W * (0.26 + i * 0.12), H * 0.52, 13, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(W * 0.12, H * 0.1, W * 0.24, H * 0.05);
  } else {
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.fillStyle = '#9fb8d8';
    ctx.font = 'bold 30px Arial, Helvetica, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('PLAYER 1', 34, H * 0.3);
    ctx.textAlign = 'right';
    ctx.fillText('PLAYER 2', W - 34, H * 0.7);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 78px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('7', W * 0.5, H * 0.3);
    ctx.fillText('5', W * 0.5, H * 0.72);
    ctx.fillStyle = '#2ec4b6';
    ctx.fillRect(W * 0.5 - 40, H * 0.47, 80, 6);
  }
  return finish(canvas, name);
}

/**
 * 窗外暮色：天空渐变 + 远处城市天际线剪影 + 零星暖色窗灯。
 * 作为自发光贴图使用（窗本身不参与光照计算），给室内带来一点冷色的环境对比。
 */
export function makeWindowTexture(name: string): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [canvas, ctx] = makeCanvas(W, H);
  const rnd = lcg(5521);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#16233f');
  sky.addColorStop(0.45, '#2b4470');
  sky.addColorStop(0.72, '#6d6a8c');
  sky.addColorStop(0.86, '#c98a6a');
  sky.addColorStop(1, '#e0a878');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 薄云
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W;
    const y = H * (0.15 + rnd() * 0.55);
    const w = 60 + rnd() * 160;
    const h = 6 + rnd() * 14;
    const g = ctx.createRadialGradient(x, y, 0, x, y, w / 2);
    g.addColorStop(0, 'rgba(255, 226, 205, 0.10)');
    g.addColorStop(1, 'rgba(255, 226, 205, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - w / 2, y - h, w, h * 2);
  }

  // 天际线：两层由远及近的楼体剪影
  const layers = [
    { base: H * 0.62, color: '#27324c', minH: 30, maxH: 120, minW: 22, maxW: 60 },
    { base: H * 0.72, color: '#141b2c', minH: 50, maxH: 170, minW: 28, maxW: 74 },
  ];
  for (const layer of layers) {
    let x = -10;
    while (x < W) {
      const w = layer.minW + rnd() * (layer.maxW - layer.minW);
      const h = layer.minH + rnd() * (layer.maxH - layer.minH);
      ctx.fillStyle = layer.color;
      ctx.fillRect(x, layer.base + (H - layer.base) - h, w, h + 40);
      // 零星亮着的窗
      for (let k = 0; k < 10; k++) {
        if (rnd() > 0.28) continue;
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255, 214, 150, 0.75)' : 'rgba(190, 215, 255, 0.55)';
        ctx.fillRect(x + 4 + rnd() * (w - 10), layer.base + (H - layer.base) - h + 6 + rnd() * (h - 16), 3, 4);
      }
      x += w + rnd() * 6;
    }
  }
  // 地面雾气，压住天际线底部
  const haze = ctx.createLinearGradient(0, H * 0.72, 0, H);
  haze.addColorStop(0, 'rgba(20, 26, 40, 0)');
  haze.addColorStop(1, 'rgba(12, 16, 26, 0.85)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);
  return finish(canvas, name);
}
