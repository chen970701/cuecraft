import type { PhysicsEvent } from '../physics/types';
import type { ShotReport } from './types';

/**
 * 自动裁判的第一层：把物理引擎记录的事件流整理成规则系统可用的击球报告。
 * 规则模块只读取本报告，不直接访问物理引擎。
 */
export function buildShotReport(events: PhysicsEvent[], cueBallId = 0): ShotReport {
  let firstContact: number | null = null;
  let firstContactTime = Number.POSITIVE_INFINITY;
  const cueContacts: number[] = [];
  const pocketed: ShotReport['pocketed'] = [];
  const cushionAfterContact = new Set<number>();
  const cushionBalls = new Set<number>();
  let cueHitCushionFirst = false;
  let cueBallPocketed = false;
  let cueBallOut = false;
  const ballsOut: number[] = [];

  for (const ev of events) {
    switch (ev.kind) {
      case 'ball-ball': {
        if (ev.a !== cueBallId && ev.b !== cueBallId) break;
        const other = ev.a === cueBallId ? ev.b : ev.a;
        cueContacts.push(other);
        if (firstContact === null) {
          firstContact = other;
          firstContactTime = ev.time;
        }
        break;
      }
      case 'ball-cushion': {
        cushionBalls.add(ev.ball);
        if (ev.ball === cueBallId && firstContact === null) cueHitCushionFirst = true;
        if (ev.time >= firstContactTime) cushionAfterContact.add(ev.ball);
        break;
      }
      case 'pocket': {
        pocketed.push({ ball: ev.ball, pocket: ev.pocket, time: ev.time });
        if (ev.ball === cueBallId) cueBallPocketed = true;
        break;
      }
      case 'out': {
        if (ev.ball === cueBallId) cueBallOut = true;
        else ballsOut.push(ev.ball);
        break;
      }
    }
  }

  return {
    events,
    firstContact,
    cueContacts,
    pocketed,
    cushionAfterContact: [...cushionAfterContact],
    cushionBalls: [...cushionBalls],
    cueHitCushionFirst,
    cueBallPocketed,
    cueBallOut,
    ballsOut,
  };
}
