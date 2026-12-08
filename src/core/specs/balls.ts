import type { GameType, GameSpec, Point } from './tables';

export interface BallMeta {
  id: number;
  label: string;
  /** 渲染用主色 */
  color: string;
  /** 是否为花色球（带白底色带） */
  striped: boolean;
  /** 斯诺克分值 */
  value: number;
}

const POOL_COLORS: Record<number, string> = {
  1: '#f5c518',
  2: '#1f4fd8',
  3: '#d92b2b',
  4: '#5b2a86',
  5: '#e8641b',
  6: '#178a3d',
  7: '#7b2d26',
  8: '#111111',
  9: '#f5c518',
  10: '#1f4fd8',
  11: '#d92b2b',
  12: '#5b2a86',
  13: '#e8641b',
  14: '#178a3d',
  15: '#7b2d26',
};

function poolBall(id: number): BallMeta {
  return {
    id,
    label: String(id),
    color: POOL_COLORS[id] ?? '#ffffff',
    striped: id >= 9 && id <= 15,
    value: 0,
  };
}

export const CHINESE8_BALLS: BallMeta[] = [
  { id: 0, label: '', color: '#f7f5ee', striped: false, value: 0 },
  ...Array.from({ length: 15 }, (_, i) => poolBall(i + 1)),
];

export const NINEBALL_BALLS: BallMeta[] = [
  { id: 0, label: '', color: '#f7f5ee', striped: false, value: 0 },
  ...Array.from({ length: 9 }, (_, i) => poolBall(i + 1)),
];

export const SNOOKER_BALLS: BallMeta[] = [
  { id: 0, label: '', color: '#f7f5ee', striped: false, value: 0 },
  ...Array.from({ length: 15 }, (_, i) => ({
    id: i + 1,
    label: '',
    color: '#b3161c',
    striped: false,
    value: 1,
  })),
  { id: 16, label: '', color: '#e8c61a', striped: false, value: 2 },
  { id: 17, label: '', color: '#1d7a34', striped: false, value: 3 },
  { id: 18, label: '', color: '#7a4a21', striped: false, value: 4 },
  { id: 19, label: '', color: '#1e4fc4', striped: false, value: 5 },
  { id: 20, label: '', color: '#e87fa5', striped: false, value: 6 },
  { id: 21, label: '', color: '#141414', striped: false, value: 7 },
];

export function ballsForGame(game: GameType): BallMeta[] {
  if (game === 'chinese8') return CHINESE8_BALLS;
  if (game === 'nineball') return NINEBALL_BALLS;
  return SNOOKER_BALLS;
}

export interface BallPlacement {
  id: number;
  x: number;
  y: number;
}

const ROW_DX = (r: number): number => r * Math.sqrt(3);

/** 三角架：第 row 行（1 起）含 row 颗球，顶点位于 (apexX, 0)，向 +x 方向展开 */
function triangleRow(apexX: number, row: number, index: number, R: number): Point {
  return {
    x: apexX + ROW_DX(row - 1) * R,
    y: (index - (row - 1) / 2) * 2 * R,
  };
}

/**
 * 中式八球摆球：顶点球置于置球点，8 号球位于第三排正中，
 * 底边两角分别放置一颗全色球与一颗花色球，其余球尽量错开。
 */
export function rackChinese8(spec: GameSpec): BallPlacement[] {
  const R = spec.dimensions.ballRadius;
  const layout: number[][] = [[1], [9, 2], [3, 8, 10], [11, 4, 14, 5], [6, 12, 13, 7, 15]];
  const out: BallPlacement[] = [];
  layout.forEach((row, r) => {
    row.forEach((id, i) => {
      const p = triangleRow(spec.footSpotX, r + 1, i, R);
      out.push({ id, x: p.x, y: p.y });
    });
  });
  return out;
}

/**
 * 美式九球摆球：菱形排列，1 号球在顶点，9 号球位于菱形正中并压在置球点上
 * （WPA 自 2025-09-15 起的新规）。
 */
export function rackNineBall(spec: GameSpec): BallPlacement[] {
  const R = spec.dimensions.ballRadius;
  const apexX = spec.footSpotX - ROW_DX(2) * R;
  const layout: number[][] = [[1], [2, 3], [4, 9, 5], [6, 7], [8]];
  const out: BallPlacement[] = [];
  layout.forEach((row, r) => {
    row.forEach((id, i) => {
      const p = triangleRow(apexX, r + 1, i, R);
      out.push({ id, x: p.x, y: p.y });
    });
  });
  return out;
}

/** 斯诺克摆球：15 颗红球成三角，顶点紧贴粉球之后但不接触；彩球置于各自置球点 */
export function rackSnooker(spec: GameSpec): BallPlacement[] {
  const R = spec.dimensions.ballRadius;
  const spots = spec.snooker!.spots;
  const apexX = spots.pink.x + 2 * R + 0.002;
  const out: BallPlacement[] = [];
  let id = 1;
  for (let row = 1; row <= 5; row++) {
    for (let i = 0; i < row; i++) {
      const p = triangleRow(apexX, row, i, R);
      out.push({ id: id++, x: p.x, y: p.y });
    }
  }
  out.push({ id: 16, ...spots.yellow });
  out.push({ id: 17, ...spots.green });
  out.push({ id: 18, ...spots.brown });
  out.push({ id: 19, ...spots.blue });
  out.push({ id: 20, ...spots.pink });
  out.push({ id: 21, ...spots.black });
  return out;
}

export function rackForGame(game: GameType, spec: GameSpec): BallPlacement[] {
  if (game === 'chinese8') return rackChinese8(spec);
  if (game === 'nineball') return rackNineBall(spec);
  return rackSnooker(spec);
}
