/** 环境（室内场景）标识 */
export type EnvironmentId = 'modern' | 'club' | 'venue';

export interface FillLight {
  position: [number, number, number];
  color: string;
  intensity: number;
  distance: number;
}

export interface EnvironmentTheme {
  id: EnvironmentId;
  name: string;
  tagline: string;
  /**
   * 房间内部尺寸（米）。球桌长边沿 x、短边沿 z。
   * height 为地面到天花板的高度。
   */
  room: { halfLength: number; halfWidth: number; height: number };
  /** 相机完全在房间外时可见的底色（正常情况下看不到） */
  background: string;
  fog: { color: string; near: number; far: number } | null;
  ambient: { color: string; intensity: number };
  hemisphere: { sky: string; ground: string; intensity: number };
  /**
   * 球桌上方的主光（唯一投射阴影的光源）：从球桌正上方打下的聚光。
   * intensity 为坎德拉（decay = 2），height 为灯离台面的高度，penumbra 为半影比例。
   */
  keyLight: { color: string; intensity: number; height: number; penumbra: number };
  /** 室内补光（不投射阴影，控制数量以保证性能） */
  fillLights: FillLight[];
  /** 环境反射强度 */
  envMapIntensity: number;
}

/** 相机活动边界（米，Three.js 坐标系） */
export interface CameraBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}
