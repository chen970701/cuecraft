import type { Quat } from '../math/vec';

export type MotionState = 'rest' | 'sliding' | 'rolling' | 'spinning';

export interface BallState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 角速度（世界坐标，z 轴垂直台面向上） */
  wx: number;
  wy: number;
  wz: number;
  /** 朝向四元数，仅用于渲染 */
  q: Quat;
  state: MotionState;
  pocketed: boolean;
  pocketId: number | null;
  /** 是否已离开球台 */
  out: boolean;
}

export interface BallBallEvent {
  kind: 'ball-ball';
  time: number;
  a: number;
  b: number;
  /** 碰撞法向接近速度 */
  speed: number;
}

export interface BallCushionEvent {
  kind: 'ball-cushion';
  time: number;
  ball: number;
  rail: string;
  speed: number;
}

export interface BallPocketEvent {
  kind: 'pocket';
  time: number;
  ball: number;
  pocket: number;
  speed: number;
}

export interface BallOutEvent {
  kind: 'out';
  time: number;
  ball: number;
}

export type PhysicsEvent = BallBallEvent | BallCushionEvent | BallPocketEvent | BallOutEvent;

export function createBall(id: number, x: number, y: number): BallState {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    q: { x: 0, y: 0, z: 0, w: 1 },
    state: 'rest',
    pocketed: false,
    pocketId: null,
    out: false,
  };
}

export const isBallActive = (b: BallState): boolean => !b.pocketed && !b.out;

export const isBallMoving = (b: BallState): boolean => b.state !== 'rest' && isBallActive(b);
