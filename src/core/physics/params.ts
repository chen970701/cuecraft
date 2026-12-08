/**
 * 物理参数。所有长度单位为米，质量为千克，时间为秒。
 * 物理参数对同一张球桌的所有模式（练习 / 对战 / 辅助开关）完全一致。
 */
export interface CueParams {
  /** 球杆等效质量（约为整杆质量的一半） */
  effectiveMass: number;
  /** 0% 力度对应的杆头速度 */
  tipSpeedMin: number;
  /** 100% 力度对应的杆头速度 */
  tipSpeedMax: number;
  /** 力度曲线指数：>1 时低力度区间更细腻 */
  powerGamma: number;
  /** 允许的最大击球点偏移（以球半径为单位），超出即视为滑杆 */
  maxOffset: number;
}

export interface PhysicsParams {
  gravity: number;
  ballRadius: number;
  ballMass: number;
  /** 滑动摩擦系数（球在台呢上打滑） */
  muSlide: number;
  /** 滚动摩擦系数 */
  muRoll: number;
  /** 垂直轴自旋衰减（rad/s²） */
  spinDecay: number;
  /** 球-球碰撞恢复系数 */
  restitutionBall: number;
  /** 球-球接触摩擦系数（决定投掷效应与旋转传递） */
  frictionBall: number;
  /** 球-库边碰撞恢复系数 */
  restitutionCushion: number;
  /** 球-库边摩擦系数（决定塞对反弹角度的影响） */
  frictionCushion: number;
  /** 库边接触点相对球心的高度（以球半径为单位，>0 表示高于球心） */
  cushionContactHeight: number;
  /** 低于该速度即判定停止 */
  stopSpeed: number;
  /** 固定物理步长 */
  fixedDt: number;
  cue: CueParams;
}

export const DEFAULT_CUE_PARAMS: CueParams = {
  effectiveMass: 0.55,
  tipSpeedMin: 0.3,
  tipSpeedMax: 10.5,
  powerGamma: 1.5,
  maxOffset: 0.75,
};
