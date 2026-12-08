import type { GameSpec, GameType } from '../specs/tables';
import { Chinese8Engine } from './chinese8';
import { NineBallEngine } from './nineball';
import { PracticeEngine } from './practice';
import { SnookerEngine } from './snooker';
import type { RuleEngine } from './types';

export * from './types';
export * from './referee';
export * from './geometry';
export { Chinese8Engine, ballGroup } from './chinese8';
export { NineBallEngine } from './nineball';
export { SnookerEngine, ballValue, isRed, isColour, ballName } from './snooker';
export { PracticeEngine } from './practice';

export function createRuleEngine(
  game: GameType,
  spec: GameSpec,
  mode: 'practice' | 'versus',
): RuleEngine {
  if (mode === 'practice') return new PracticeEngine(spec);
  if (game === 'chinese8') return new Chinese8Engine(spec);
  if (game === 'nineball') return new NineBallEngine(spec);
  return new SnookerEngine(spec);
}
