import { DEFAULT_CUE_PARAMS, type PhysicsParams } from '../physics/params';
import type { TableDimensions } from '../physics/table';

export type GameType = 'chinese8' | 'nineball' | 'snooker';

export interface Point {
  x: number;
  y: number;
}

export interface SnookerLayout {
  /** 开球线（距底库 737mm） */
  baulkLineX: number;
  /** D 区半径 292mm */
  dRadius: number;
  spots: {
    yellow: Point;
    green: Point;
    brown: Point;
    blue: Point;
    pink: Point;
    black: Point;
  };
}

export interface GameSpec {
  game: GameType;
  label: string;
  ruleName: string;
  ruleVersion: string;
  ruleSource: string;
  dimensions: TableDimensions;
  physics: PhysicsParams;
  /** 置球点（顶库一侧）x 坐标 */
  footSpotX: number;
  /** 开球线（底库一侧）x 坐标 */
  headStringX: number;
  /** 母球初始位置 */
  cueBallStart: Point;
  snooker?: SnookerLayout;
}

const G = 9.81;

function poolPhysics(radius: number, mass: number): PhysicsParams {
  return {
    gravity: G,
    ballRadius: radius,
    ballMass: mass,
    muSlide: 0.2,
    muRoll: 0.0105,
    // 5·μ_sp·g / (2R)，μ_sp ≈ 0.02
    spinDecay: (5 * 0.02 * G) / (2 * radius),
    restitutionBall: 0.94,
    frictionBall: 0.06,
    restitutionCushion: 0.8,
    frictionCushion: 0.14,
    // 库边鼻线高度约为球直径的 63.5%，即高于球心约 0.27R
    cushionContactHeight: 0.27,
    stopSpeed: 0.005,
    fixedDt: 1 / 240,
    cue: { ...DEFAULT_CUE_PARAMS },
  };
}

/**
 * 中式八球
 * 规则：中国台球协会《中式台球竞赛规则》2024 版
 * 球台：内沿 2540 × 1270 mm；置球点距顶库 635 mm；开球线距底库 450 mm；
 * 球：直径 57.15 mm（规则 57.1~57.2），重量 156~170 g。
 * 袋口宽度规则未作规定，此处取国内中式八球球台的常见厂商规格。
 */
export const CHINESE8_SPEC: GameSpec = (() => {
  const length = 2.54;
  const width = 1.27;
  const radius = 0.05715 / 2;
  const halfL = length / 2;
  return {
    game: 'chinese8',
    label: '中式八球',
    ruleName: '中国台球协会《中式台球竞赛规则》',
    ruleVersion: '2024 版',
    ruleSource: '中国台球协会（CBSA）公布的中式台球竞赛规则',
    dimensions: { length, width, cornerMouth: 0.086, sideMouth: 0.096, ballRadius: radius },
    physics: poolPhysics(radius, 0.17),
    footSpotX: halfL - 0.635,
    headStringX: -halfL + 0.45,
    cueBallStart: { x: -halfL + 0.3, y: 0 },
  };
})();

/**
 * 美式九球
 * 规则：WPA《Rules of Play》第 5 章，2026-10-21 生效版
 * 球台：9 尺台 2540 × 1270 mm；置球点与开球线各距对应短库 635 mm；
 * 袋口：角袋 114.3~117.5 mm，中袋 127~130 mm（WPA 器材规格）。
 */
export const NINEBALL_SPEC: GameSpec = (() => {
  const length = 2.54;
  const width = 1.27;
  const radius = 0.05715 / 2;
  const halfL = length / 2;
  return {
    game: 'nineball',
    label: '美式九球',
    ruleName: 'WPA《Rules of Play》',
    ruleVersion: '2026-10-21 生效版（第 5 章 9-Ball）',
    ruleSource: '世界台球协会（WPA）官方规则',
    dimensions: { length, width, cornerMouth: 0.1143, sideMouth: 0.127, ballRadius: radius },
    physics: poolPhysics(radius, 0.17),
    footSpotX: halfL - 0.635,
    headStringX: -halfL + 0.635,
    cueBallStart: { x: -halfL + 0.45, y: 0 },
  };
})();

/**
 * 斯诺克
 * 规则：WPBSA《斯诺克与英式台球官方规则》2024-25（2024 年 9 月发布）
 * 球台：3569 × 1778 mm；开球线距底库 737 mm；D 区半径 292 mm；
 * 黑球点距顶库 324 mm；粉球点为蓝球点与顶库连线中点；
 * 球：直径 52.5 mm（规则未规定重量，取比赛用球常见值 142 g）；
 * 袋口：规则仅规定最窄处不小于 85 mm，此处取标准球台模板的常见袋口宽度。
 */
export const SNOOKER_SPEC: GameSpec = (() => {
  const length = 3.569;
  const width = 1.778;
  const radius = 0.0525 / 2;
  const halfL = length / 2;
  const baulkLineX = -halfL + 0.737;
  const physics = poolPhysics(radius, 0.142);
  physics.muRoll = 0.009; // 斯诺克台呢更快
  physics.spinDecay = (5 * 0.02 * G) / (2 * radius);
  return {
    game: 'snooker',
    label: '斯诺克',
    ruleName: 'WPBSA《斯诺克与英式台球官方规则》',
    ruleVersion: '2024-25（2024 年 9 月发布）',
    ruleSource: '世界职业比利与斯诺克协会（WPBSA）官方规则手册',
    dimensions: { length, width, cornerMouth: 0.089, sideMouth: 0.092, ballRadius: radius },
    physics,
    footSpotX: halfL - 0.324,
    headStringX: baulkLineX,
    cueBallStart: { x: baulkLineX - 0.12, y: 0.15 },
    snooker: {
      baulkLineX,
      dRadius: 0.292,
      spots: {
        // 从开球区一侧向顶库看，D 区右侧交点为黄球点，左侧为绿球点
        yellow: { x: baulkLineX, y: -0.292 },
        green: { x: baulkLineX, y: 0.292 },
        brown: { x: baulkLineX, y: 0 },
        blue: { x: 0, y: 0 },
        pink: { x: halfL / 2, y: 0 },
        black: { x: halfL - 0.324, y: 0 },
      },
    },
  };
})();

export const GAME_SPECS: Record<GameType, GameSpec> = {
  chinese8: CHINESE8_SPEC,
  nineball: NINEBALL_SPEC,
  snooker: SNOOKER_SPEC,
};
