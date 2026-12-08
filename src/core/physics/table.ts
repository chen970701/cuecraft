/**
 * 球桌几何：库边鼻线（带袋口缺口）、袋角端点、落袋判定圆。
 * 台面坐标系：x 沿球桌长边，y 沿短边，原点在台面中心，z 垂直台面向上。
 */
export interface RailSegment {
  id: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** 指向台面内部的单位法向 */
  nx: number;
  ny: number;
}

export interface Pocket {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: 'corner' | 'side';
}

export interface TableDimensions {
  /** 库边内沿长度 */
  length: number;
  /** 库边内沿宽度 */
  width: number;
  /** 角袋袋口宽度（两侧库边鼻线端点之间的直线距离） */
  cornerMouth: number;
  /** 中袋袋口宽度 */
  sideMouth: number;
  ballRadius: number;
}

export interface TableGeometry {
  length: number;
  width: number;
  halfLength: number;
  halfWidth: number;
  rails: RailSegment[];
  pockets: Pocket[];
}

const SQRT2 = Math.SQRT2;

export function buildTableGeometry(dim: TableDimensions): TableGeometry {
  const hl = dim.length / 2;
  const hw = dim.width / 2;
  const R = dim.ballRadius;

  // 角袋：两条相邻库边各切掉 dc，使两鼻线端点间距等于 cornerMouth
  const dc = dim.cornerMouth / SQRT2;
  const ds = dim.sideMouth / 2;

  const rails: RailSegment[] = [
    // 上长库（y = +hw），法向朝下
    { id: 'top-left', ax: -hl + dc, ay: hw, bx: -ds, by: hw, nx: 0, ny: -1 },
    { id: 'top-right', ax: ds, ay: hw, bx: hl - dc, by: hw, nx: 0, ny: -1 },
    // 下长库（y = -hw），法向朝上
    { id: 'bottom-left', ax: -hl + dc, ay: -hw, bx: -ds, by: -hw, nx: 0, ny: 1 },
    { id: 'bottom-right', ax: ds, ay: -hw, bx: hl - dc, by: -hw, nx: 0, ny: 1 },
    // 右短库（x = +hl），法向朝左
    { id: 'right', ax: hl, ay: -hw + dc, bx: hl, by: hw - dc, nx: -1, ny: 0 },
    // 左短库（x = -hl），法向朝右
    { id: 'left', ax: -hl, ay: -hw + dc, bx: -hl, by: hw - dc, nx: 1, ny: 0 },
  ];

  const cornerRadius = R * 1.2;
  const sideRadius = R * 1.15;
  const sideOffset = 0.01;

  const pockets: Pocket[] = [
    { id: 0, x: -hl, y: -hw, radius: cornerRadius, kind: 'corner' },
    { id: 1, x: 0, y: -hw - sideOffset, radius: sideRadius, kind: 'side' },
    { id: 2, x: hl, y: -hw, radius: cornerRadius, kind: 'corner' },
    { id: 3, x: -hl, y: hw, radius: cornerRadius, kind: 'corner' },
    { id: 4, x: 0, y: hw + sideOffset, radius: sideRadius, kind: 'side' },
    { id: 5, x: hl, y: hw, radius: cornerRadius, kind: 'corner' },
  ];

  return {
    length: dim.length,
    width: dim.width,
    halfLength: hl,
    halfWidth: hw,
    rails,
    pockets,
  };
}
