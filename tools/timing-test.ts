import { deepStrictEqual, ok } from 'node:assert/strict';
import { GameLogic, type Role } from '../src/core/GameLogic';

const input = { mx: 0, mz: 0, sprint: false, interact: false, skill1: false, skill2: false };
for (const [role, seconds] of [['custodian', 45], ['civilian', 180], ['civilian', 30]] as [Role, number][]) {
  const game = new GameLogic(role, 1, true);
  for (let i = 0; i < seconds * 30; i++) game.update(1/30, input);
  game.drainEvents();
  const before = game.getState();
  game.update(0, input);
  deepStrictEqual(game.getState(), before, 'a redraw must not advance AI');
  deepStrictEqual(game.drainEvents(), []);
  game.update(1/30, input);
  for (const unit of game.getState().units) {
    ok([unit.x, unit.z, unit.speedNow, unit.rot].every(Number.isFinite), unit.id);
  }
  console.log(role, seconds, 'zero-step redraw OK');
}
