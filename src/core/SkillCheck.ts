import type { SkillCheck } from './GameLogic';

/** Practice and live play share the same timing. Only the caller draws a random number. */
export function createSkillCheck(roll: number): SkillCheck {
  const z0 = 0.55 + roll * 0.25;
  return { t: 0, dur: 1.15, z0, z1: z0 + 0.14 };
}

// Judge the needle the player saw. Adding the next simulation step before
// sampling it made identical taps depend on the next frame's duration.
export function inBand(sc:SkillCheck){
  return sc.t>=sc.z0 && sc.t<=sc.z1;
}
