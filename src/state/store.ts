import { create } from 'zustand';
import { sound } from '@/audio/sound';
import { Match, type MatchConfig, type MatchResult } from '@/core/game/match';
import type { ShotIntent } from '@/core/physics';
import type { DecisionInput, PendingDecision } from '@/core/rules';
import { isEnvironmentId } from '@/render/environments/themes';
import type { EnvironmentId } from '@/render/environments/types';
import {
  computeStats,
  listMatches,
  saveMatch,
  type HistoryStats,
  type MatchRecord,
} from '@/persistence/history';

export type Screen = 'lobby' | 'game' | 'result' | 'history' | 'rules' | 'settings';
export type CameraMode = 'overview' | 'firstPerson';

export interface StrikeAnim {
  t: number;
  prepare: number;
  back: number;
  forward: number;
  follow: number;
  contactAt: number;
  total: number;
  applied: boolean;
  intent: ShotIntent;
}

/**
 * 高频数据（瞄准角度、出杆动画）放在可变对象里，
 * 避免每帧触发 React 重渲染；渲染层直接读取。
 */
export const liveRefs: {
  aimAngle: number;
  strike: StrikeAnim | null;
  /** 递增即请求相机回到默认视角 */
  viewReset: number;
  /** 双指手势结束后的短暂抑制期：避免捏合抬起时的 click 误触发锁定瞄准 */
  touchGestureUntil: number;
} = {
  aimAngle: 0,
  strike: null,
  viewReset: 0,
  touchGestureUntil: 0,
};

const SETTINGS_KEY = 'real-billiards-3d-settings';

interface Settings {
  volume: number;
  muted: boolean;
  aimAssist: boolean;
  /** 目标球指向线（新手辅助） */
  aimGuide: boolean;
  /** 室内环境 */
  environment: EnvironmentId;
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings>;
      return {
        volume: typeof parsed.volume === 'number' ? parsed.volume : 0.7,
        muted: Boolean(parsed.muted),
        aimAssist: parsed.aimAssist !== false,
        aimGuide: parsed.aimGuide !== false,
        environment: isEnvironmentId(parsed.environment) ? parsed.environment : 'modern',
      };
    }
  } catch {
    /* 忽略读取失败 */
  }
  return { volume: 0.7, muted: false, aimAssist: true, aimGuide: true, environment: 'modern' };
}

function persistSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* 忽略写入失败 */
  }
}

export interface AppState {
  screen: Screen;
  match: Match | null;
  config: MatchConfig | null;
  revision: number;
  power: number;
  tipX: number;
  tipY: number;
  cameraMode: CameraMode;
  /** 自由观察模式：左键拖动平移、右键拖动旋转、滚轮缩放，鼠标移动不再改变瞄准角 */
  observing: boolean;
  /** 进入观察模式前的视角，返回瞄准时恢复，避免视角跳变 */
  cameraModeBeforeObserve: CameraMode;
  /** 瞄准锁定：锁定后鼠标移动不再改变瞄准方向，改用方向键微调 */
  aimLocked: boolean;
  aimAssist: boolean;
  /** 目标球指向线：接触位置与目标球大致运动方向（纯几何辅助，不影响物理结果） */
  aimGuide: boolean;
  /** 当前室内环境（只影响渲染，不影响物理） */
  environment: EnvironmentId;
  message: string;
  decision: PendingDecision | null;
  placing: boolean;
  lastResult: MatchResult | null;
  records: MatchRecord[];
  stats: HistoryStats | null;
  volume: number;
  muted: boolean;

  startMatch: (config: MatchConfig) => void;
  requestShot: () => void;
  tick: (dt: number) => void;
  placeCueBall: (x: number, y: number) => boolean;
  resolveDecision: (input: DecisionInput) => void;
  declarePushOut: () => void;
  nominateFreeBall: (ball: number | null) => void;
  concede: () => void;
  quitMatch: () => void;
  rematch: () => void;
  setPower: (v: number) => void;
  setTip: (x: number, y: number) => void;
  setCameraMode: (m: CameraMode) => void;
  toggleObserving: () => void;
  toggleAimLock: () => void;
  toggleAimGuide: () => void;
  setEnvironment: (id: EnvironmentId) => void;
  resetView: () => void;
  toggleAimAssist: () => void;
  setScreen: (s: Screen) => void;
  setVolume: (v: number) => void;
  setMuted: (m: boolean) => void;
  loadHistory: () => Promise<void>;
}

const initial = loadSettings();
sound.setVolume(initial.volume);
sound.setMuted(initial.muted);

export const useApp = create<AppState>((set, get) => {
  /** 持久化设置：只写 localStorage，不触碰比赛与物理状态 */
  const saveSettings = (patch: Partial<Settings> = {}): void => {
    const s = get();
    persistSettings({
      volume: s.volume,
      muted: s.muted,
      aimAssist: s.aimAssist,
      aimGuide: s.aimGuide,
      environment: s.environment,
      ...patch,
    });
  };

  return {
  screen: 'lobby',
  match: null,
  config: null,
  revision: 0,
  power: 40,
  tipX: 0,
  tipY: 0,
  cameraMode: 'overview',
  observing: false,
  cameraModeBeforeObserve: 'overview',
  aimLocked: false,
  aimAssist: initial.aimAssist,
  aimGuide: initial.aimGuide,
  environment: initial.environment,
  message: '',
  decision: null,
  placing: false,
  lastResult: null,
  records: [],
  stats: null,
  volume: initial.volume,
  muted: initial.muted,

  startMatch: (config) => {
    const match = new Match(config);
    liveRefs.aimAngle = 0;
    liveRefs.strike = null;
    liveRefs.viewReset++;
    set({
      screen: 'game',
      match,
      config,
      revision: get().revision + 1,
      power: 40,
      tipX: 0,
      tipY: 0,
      cameraMode: 'overview',
      observing: false,
      cameraModeBeforeObserve: 'overview',
      aimLocked: false,
      message: match.objective(),
      decision: null,
      placing: match.ballInHand !== 'none',
      lastResult: null,
    });
  },

  requestShot: () => {
    const { match, power, tipX, tipY, placing, observing } = get();
    if (!match || match.phase !== 'aiming' || liveRefs.strike) return;
    if (observing) return; // 观察模式下不允许击球，避免误触
    if (placing) {
      // 自由球尚未确认时，若母球当前位置已合法则直接采用，否则必须先摆放
      const cue = match.cueBall;
      if (!match.canPlaceCueBall(cue.x, cue.y)) return;
      set({ placing: false });
    }
    const intent: ShotIntent = {
      angle: liveRefs.aimAngle,
      power,
      tipX,
      tipY,
    };
    // 出杆动画只负责表现，物理冲击在接触瞬间按击球意图计算
    const back = 0.28 + 0.3 * (power / 100);
    const prepare = 0.18;
    const forward = 0.11;
    const follow = 0.22;
    liveRefs.strike = {
      t: 0,
      prepare,
      back,
      forward,
      follow,
      contactAt: prepare + back + forward,
      total: prepare + back + forward + follow,
      applied: false,
      intent,
    };
    // 出杆后解除瞄准锁定，下一杆重新用鼠标瞄准
    set({ revision: get().revision + 1, aimLocked: false });
  },

  tick: (dt) => {
    const { match } = get();
    if (!match) return;

    const anim = liveRefs.strike;
    if (anim) {
      anim.t += dt;
      if (!anim.applied && anim.t >= anim.contactAt) {
        anim.applied = true;
        const impact = match.shoot(anim.intent);
        sound.cueHit(impact.tipSpeed);
      }
      if (anim.t >= anim.total) {
        liveRefs.strike = null;
        // 出杆动画结束后自动进入观察模式：球滚动期间可以自由平移 / 旋转 / 缩放看球局，
        // 球停后按 V（或点「返回瞄准」）回到瞄准。
        if (match.phase === 'simulating' && !get().observing) {
          set({
            observing: true,
            cameraModeBeforeObserve: get().cameraMode,
            cameraMode: 'overview',
            revision: get().revision + 1,
          });
        }
      }
    }

    if (match.phase === 'simulating') {
      const events = match.update(dt);
      sound.handleEvents(events);
      if (match.readyToAdjudicate()) {
        const outcome = match.finishShot();
        const placing = outcome.ballInHand !== 'none';
        set({
          message: outcome.message,
          decision: outcome.decision,
          placing,
          revision: get().revision + 1,
        });
        if (outcome.frameOver) {
          const result = match.result();
          if (result) {
            void saveMatch(result).then(() => get().loadHistory());
            set({ lastResult: result });
            setTimeout(() => set({ screen: 'result' }), 1400);
          }
        }
      }
    }

    let maxSpeed = 0;
    for (const b of match.sim.balls) {
      if (b.pocketed || b.out) continue;
      const s = Math.hypot(b.vx, b.vy);
      if (s > maxSpeed) maxSpeed = s;
    }
    sound.updateRolling(maxSpeed / 3);
  },

  placeCueBall: (x, y) => {
    const { match } = get();
    if (!match) return false;
    const ok = match.placeCueBall(x, y);
    if (ok) set({ placing: false, message: match.objective(), revision: get().revision + 1 });
    return ok;
  },

  resolveDecision: (input) => {
    const { match } = get();
    if (!match) return;
    const outcome = match.resolveDecision(input);
    set({
      message: outcome.message,
      decision: outcome.decision,
      placing: outcome.ballInHand !== 'none',
      revision: get().revision + 1,
    });
    if (outcome.frameOver) {
      const result = match.result();
      if (result) {
        void saveMatch(result).then(() => get().loadHistory());
        set({ lastResult: result });
        setTimeout(() => set({ screen: 'result' }), 1400);
      }
    }
  },

  declarePushOut: () => {
    const { match } = get();
    if (!match) return;
    match.engine.declarePushOut();
    set({ message: '已声明推杆：本杆无需先碰最小号球，也无需有球碰库。', revision: get().revision + 1 });
  },

  nominateFreeBall: (ball) => {
    const { match } = get();
    if (!match) return;
    match.engine.nominateFreeBall(ball);
    set({
      message: ball === null ? '已放弃自由球。' : `已指定 ${ball} 号球作为自由球。`,
      revision: get().revision + 1,
    });
  },

  concede: () => {
    const { match } = get();
    if (!match) return;
    const outcome = match.concede(match.currentPlayer);
    set({ message: outcome.message, revision: get().revision + 1 });
    const result = match.result();
    if (result) {
      void saveMatch(result).then(() => get().loadHistory());
      set({ lastResult: result });
      setTimeout(() => set({ screen: 'result' }), 1000);
    }
  },

  quitMatch: () => {
    // 中途退出不记录胜负
    liveRefs.strike = null;
    set({ screen: 'lobby', match: null, config: null, decision: null, placing: false });
  },

  rematch: () => {
    const { config } = get();
    if (config) get().startMatch(config);
  },

  setPower: (v) => set({ power: Math.min(100, Math.max(0, v)) }),
  setTip: (x, y) => {
    const max = 0.75;
    const len = Math.hypot(x, y);
    if (len > max) {
      set({ tipX: (x / len) * max, tipY: (y / len) * max });
    } else {
      set({ tipX: x, tipY: y });
    }
  },
  setCameraMode: (m) => set({ cameraMode: m, observing: m === 'firstPerson' ? false : get().observing }),
  toggleObserving: () => {
    const { observing, cameraMode } = get();
    if (!observing) {
      // 观察只在俯视视角下有意义；记住原视角，返回时恢复，避免视角跳变
      set({ observing: true, cameraModeBeforeObserve: cameraMode, cameraMode: 'overview' });
    } else {
      set({ observing: false, cameraMode: get().cameraModeBeforeObserve });
    }
  },
  toggleAimLock: () => {
    const { match, aimLocked, observing, placing } = get();
    // 摆放自由球时点击台面用于放球，不做锁定
    if (!match || match.phase !== 'aiming' || liveRefs.strike || observing || placing) return;
    set({ aimLocked: !aimLocked, revision: get().revision + 1 });
  },
  resetView: () => {
    liveRefs.viewReset++;
    set({ revision: get().revision + 1 });
  },
  toggleAimAssist: () => {
    const next = !get().aimAssist;
    set({ aimAssist: next });
    saveSettings({ aimAssist: next });
  },
  toggleAimGuide: () => {
    const next = !get().aimGuide;
    set({ aimGuide: next });
    saveSettings({ aimGuide: next });
  },
  /** 切换室内环境：只改渲染，物理状态与比赛进度完全不受影响 */
  setEnvironment: (id) => {
    if (get().environment === id) return;
    set({ environment: id });
    saveSettings({ environment: id });
  },
  setScreen: (s) => set({ screen: s }),
  setVolume: (v) => {
    sound.setVolume(v);
    set({ volume: v });
    saveSettings({ volume: v });
  },
  setMuted: (m) => {
    sound.setMuted(m);
    set({ muted: m });
    saveSettings({ muted: m });
  },
  loadHistory: async () => {
    const records = await listMatches();
    set({ records, stats: computeStats(records) });
  },
  };
});
