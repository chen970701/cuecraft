import type { CameraBounds, EnvironmentId, EnvironmentTheme } from './types';

/**
 * 地面高度（Three.js 坐标系）。
 * 台呢表面在 y = 0，标准球桌台面离地 0.78 m。
 */
export const FLOOR_Y = -0.78;

/** 相机与墙面的最小间距：保证相机不会钻进靠墙的家具里，也不会被家具挡住球桌 */
const WALL_MARGIN = 1.2;
/** 相机与天花板的最小间距 */
const CEILING_MARGIN = 0.3;
/** 相机最低高度（高于台面，避免视线被库边挡住） */
const MIN_CAMERA_Y = 0.25;

export const THEMES: Record<EnvironmentId, EnvironmentTheme> = {
  modern: {
    id: 'modern',
    name: '现代简约台球室',
    tagline: '浅色橡木地板 · 白墙 · 线性灯带',
    room: { halfLength: 6.5, halfWidth: 4.7, height: 4.4 },
    background: '#1b1e23',
    fog: { color: '#1b1e23', near: 18, far: 46 },
    ambient: { color: '#ffffff', intensity: 0.2 },
    hemisphere: { sky: '#ffffff', ground: '#b8a48c', intensity: 0.18 },
    keyLight: { color: '#fff4e6', intensity: 19, height: 3.0, penumbra: 0.55 },
    fillLights: [
      { position: [-4.2, 2.9, -2.6], color: '#fff1dc', intensity: 1.5, distance: 12 },
      { position: [4.2, 2.9, 2.6], color: '#fff1dc', intensity: 1.5, distance: 12 },
    ],
    envMapIntensity: 0.45,
  },
  club: {
    id: 'club',
    name: '高级私人会所',
    tagline: '胡桃木护墙 · 酒红地毯 · 暖色壁灯',
    room: { halfLength: 6.2, halfWidth: 4.6, height: 4.4 },
    background: '#120c09',
    fog: { color: '#120c09', near: 14, far: 36 },
    ambient: { color: '#ffe9cf', intensity: 0.12 },
    hemisphere: { sky: '#ffd9a8', ground: '#2a1c14', intensity: 0.14 },
    keyLight: { color: '#ffe2b8', intensity: 18, height: 2.9, penumbra: 0.6 },
    fillLights: [
      { position: [4.4, 2.3, -1.2], color: '#ffb86b', intensity: 1.6, distance: 9 },
      { position: [-4.4, 2.3, 1.4], color: '#ffb86b', intensity: 1.4, distance: 9 },
      { position: [0, 2.6, -3.4], color: '#ffc98a', intensity: 1.2, distance: 8 },
    ],
    envMapIntensity: 0.35,
  },
  venue: {
    id: 'venue',
    name: '专业赛事场馆',
    tagline: '高顶桁架灯 · 观众席 · 记分屏',
    room: { halfLength: 13, halfWidth: 9, height: 8.5 },
    background: '#0b0e14',
    fog: { color: '#0b0e14', near: 26, far: 64 },
    ambient: { color: '#e4ecff', intensity: 0.2 },
    hemisphere: { sky: '#eaf1ff', ground: '#1e232c', intensity: 0.2 },
    keyLight: { color: '#ffffff', intensity: 68, height: 5.6, penumbra: 0.5 },
    fillLights: [
      { position: [-7, 5.2, -4], color: '#dfeaff', intensity: 2.4, distance: 22 },
      { position: [7, 5.2, 4], color: '#dfeaff', intensity: 2.4, distance: 22 },
      { position: [0, 5.6, -6], color: '#eef3ff', intensity: 2.0, distance: 20 },
    ],
    envMapIntensity: 0.5,
  },
};

export const ENVIRONMENT_IDS: EnvironmentId[] = ['modern', 'club', 'venue'];

export function isEnvironmentId(v: unknown): v is EnvironmentId {
  return typeof v === 'string' && (ENVIRONMENT_IDS as string[]).includes(v);
}

/**
 * 相机活动边界：始终留在房间内部，并与墙面、天花板保持间距。
 * 这样环境（墙、家具、吊灯）永远不会挡在相机与球桌之间。
 */
export function cameraBounds(theme: EnvironmentTheme): CameraBounds {
  const { halfLength, halfWidth, height } = theme.room;
  return {
    minX: -(halfLength - WALL_MARGIN),
    maxX: halfLength - WALL_MARGIN,
    minZ: -(halfWidth - WALL_MARGIN),
    maxZ: halfWidth - WALL_MARGIN,
    minY: MIN_CAMERA_Y,
    maxY: FLOOR_Y + height - CEILING_MARGIN,
  };
}
