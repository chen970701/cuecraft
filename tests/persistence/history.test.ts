import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearMatches,
  computeStats,
  getMatch,
  listMatches,
  saveMatch,
  type MatchRecord,
} from '@/persistence/history';

const base = (over: Partial<MatchRecord> = {}): Omit<MatchRecord, 'no'> => ({
  game: 'chinese8',
  mode: 'versus',
  players: ['甲', '乙'],
  winner: 0,
  score: [7, 3],
  shots: [12, 9],
  startedAt: 1000,
  finishedAt: 2000,
  durationMs: 1000,
  ...over,
});

describe('比赛历史持久化（IndexedDB）', () => {
  beforeEach(async () => {
    await clearMatches();
  });

  it('保存后可读取，且按完成时间倒序', async () => {
    const a = await saveMatch(base({ finishedAt: 2000, players: ['甲', '乙'] }));
    const b = await saveMatch(base({ finishedAt: 3000, players: ['丙', '丁'], winner: 1 }));
    expect(a).toBe(1);
    expect(b).toBe(2);

    const all = await listMatches();
    expect(all).toHaveLength(2);
    expect(all[0].players).toEqual(['丙', '丁']);
    expect(all[1].players).toEqual(['甲', '乙']);
  });

  it('可按编号查询单场比赛详情', async () => {
    const no = await saveMatch(base({ game: 'snooker', score: [68, 32] }));
    const record = await getMatch(no);
    expect(record?.game).toBe('snooker');
    expect(record?.score).toEqual([68, 32]);
  });

  it('统计：总场数、各玩法场次、玩家胜场与胜率', async () => {
    await saveMatch(base({ game: 'chinese8', players: ['甲', '乙'], winner: 0 }));
    await saveMatch(base({ game: 'nineball', players: ['甲', '乙'], winner: 1 }));
    await saveMatch(base({ game: 'snooker', players: ['甲', '丙'], winner: 0 }));
    await saveMatch(
      base({ mode: 'practice', players: ['练习者', ''], winner: 0, game: 'nineball' }),
    );

    const records = await listMatches();
    const stats = computeStats(records);

    expect(stats.total).toBe(4);
    expect(stats.versusTotal).toBe(3);
    expect(stats.byGame).toEqual({ chinese8: 1, nineball: 2, snooker: 1 });

    const jia = stats.players.find((p) => p.name === '甲')!;
    expect(jia.matches).toBe(3);
    expect(jia.wins).toBe(2);
    expect(jia.winRate).toBeCloseTo(2 / 3, 5);

    const yi = stats.players.find((p) => p.name === '乙')!;
    expect(yi.matches).toBe(2);
    expect(yi.wins).toBe(1);
    // 练习模式不计入胜率统计
    expect(stats.players.find((p) => p.name === '练习者')).toBeUndefined();
  });

  it('清空后不再有记录', async () => {
    await saveMatch(base());
    await clearMatches();
    expect(await listMatches()).toHaveLength(0);
  });
});
