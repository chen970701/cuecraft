import type { MatchMode } from '../core/game/match';
import type { GameType } from '../core/specs/tables';

export interface MatchRecord {
  id?: number;
  /** 比赛编号（自增主键） */
  no: number;
  game: GameType;
  mode: MatchMode;
  players: [string, string];
  winner: number | null;
  score: [number, number];
  shots: [number, number];
  startedAt: number;
  finishedAt: number;
  durationMs: number;
}

export interface PlayerStat {
  name: string;
  matches: number;
  wins: number;
  winRate: number;
}

export interface HistoryStats {
  total: number;
  versusTotal: number;
  byGame: Record<GameType, number>;
  players: PlayerStat[];
  recent: MatchRecord[];
}

const DB_NAME = 'real-billiards-3d';
const DB_VERSION = 1;
const STORE = 'matches';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'no', autoIncrement: true });
        store.createIndex('finishedAt', 'finishedAt', { unique: false });
        store.createIndex('game', 'game', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        t.oncomplete = () => db.close();
      }),
  );
}

/** 保存一场已完成的比赛 */
export async function saveMatch(record: Omit<MatchRecord, 'no'>): Promise<number> {
  const key = await tx<IDBValidKey>('readwrite', (store) => store.add(record));
  return Number(key);
}

export async function listMatches(): Promise<MatchRecord[]> {
  const all = await tx<MatchRecord[]>('readonly', (store) => store.getAll());
  return all.sort((a, b) => b.finishedAt - a.finishedAt);
}

export async function getMatch(no: number): Promise<MatchRecord | undefined> {
  return tx<MatchRecord | undefined>('readonly', (store) => store.get(no));
}

export async function clearMatches(): Promise<void> {
  await tx<undefined>('readwrite', (store) => store.clear());
}

/** 由历史记录计算统计信息（胜率只统计双人对战） */
export function computeStats(records: MatchRecord[]): HistoryStats {
  const byGame: Record<GameType, number> = { chinese8: 0, nineball: 0, snooker: 0 };
  const map = new Map<string, { matches: number; wins: number }>();

  for (const r of records) {
    byGame[r.game] += 1;
    if (r.mode !== 'versus') continue;
    r.players.forEach((name, idx) => {
      if (!name) return;
      const s = map.get(name) ?? { matches: 0, wins: 0 };
      s.matches += 1;
      if (r.winner === idx) s.wins += 1;
      map.set(name, s);
    });
  }

  const players: PlayerStat[] = [...map.entries()]
    .map(([name, s]) => ({
      name,
      matches: s.matches,
      wins: s.wins,
      winRate: s.matches > 0 ? s.wins / s.matches : 0,
    }))
    .sort((a, b) => b.wins - a.wins || b.matches - a.matches);

  return {
    total: records.length,
    versusTotal: records.filter((r) => r.mode === 'versus').length,
    byGame,
    players,
    recent: records.slice(0, 20),
  };
}
