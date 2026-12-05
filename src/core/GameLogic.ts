/**
 * GameLogic.ts — 完整4v1对局循环
 * 单机模式：本地玩家 + AI队友/对手
 * 对局规则严格对应设定集§8.1-8.5
 */

export type Role = 'civilian' | 'custodian';
export type UnitState = 'ok' | 'down' | 'captured' | 'escaped';

export interface Unit {
  id: string;
  role: Role;
  x: number;
  z: number;
  rot: number;
  state: UnitState;
  speed: number;
  sprintSpeed: number;
  sprinting: boolean;
}

export interface TaskPoint {
  id: string;
  x: number;
  z: number;
  done: boolean;
  workerCount: number;
  progress: number;
}

export interface ExitPoint {
  id: string;
  x: number;
  z: number;
  active: boolean;
  activating: boolean;
  activateProgress: number;
}

export type MatchPhase = 'playing' | 'civilian_win' | 'custodian_win' | 'draw';

export interface MatchState {
  phase: MatchPhase;
  timeLeft: number;
  tasksDone: number;
  tasksTotal: number;
  tasks: TaskPoint[];
  exits: ExitPoint[];
  units: Unit[];
  staticWarning: number;
  custodianAlert: boolean;
}

// Internal mutable state
interface InternalUnit extends Unit {
  downTimer: number;    // seconds until captured after going down
  rescueTimer: number;  // seconds of rescue progress
  aiTarget: string | null; // taskId or 'flee'
  patrolIndex: number;
}

const TASK_POSITIONS: [number, number][] = [
  [-2, -18], [-10, -12], [-4, -6], [8, -16], [4, 2], [-18, -4],
];

const EXIT_POSITIONS: [string, number, number][] = [
  ['exit_a', -2, -28],
  ['exit_b', 14, -4],
];

const CIVILIAN_SPAWNS: [number, number][] = [[0, 0], [4, 2], [-3, 3], [2, -3]];
const CUSTODIAN_SPAWN: [number, number] = [0, -20];

function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.sqrt((ax - bx) ** 2 + (az - bz) ** 2);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class GameLogic {
  private localId: string;
  private units: InternalUnit[] = [];
  private tasks: TaskPoint[] = [];
  private exits: ExitPoint[] = [];
  private timeLeft = 480;
  private phase: MatchPhase = 'playing';
  private taskRate = 1 / 40; // ~40s per task solo

  constructor(localId: string, localRole: Role) {
    this.localId = localId;
    void localRole; // role used only to determine which unit gets localId

    // Tasks
    TASK_POSITIONS.forEach(([x, z], i) => {
      this.tasks.push({ id: `task_${i}`, x, z, done: false, workerCount: 0, progress: 0 });
    });

    // Exits
    EXIT_POSITIONS.forEach(([id, x, z]) => {
      this.exits.push({ id, x, z, active: false, activating: false, activateProgress: 0 });
    });

    // Spawn civilians
    CIVILIAN_SPAWNS.forEach(([x, z], i) => {
      const isLocal = localRole === 'civilian' && i === 0;
      this.units.push({
        id: isLocal ? localId : `civ_${i}`,
        role: 'civilian',
        x, z, rot: 0,
        state: 'ok',
        speed: 3.6,
        sprintSpeed: 4.8,
        sprinting: false,
        downTimer: 0,
        rescueTimer: 0,
        aiTarget: null,
        patrolIndex: i % TASK_POSITIONS.length,
      });
    });

    // Spawn custodian
    const isLocalCust = localRole === 'custodian';
    this.units.push({
      id: isLocalCust ? localId : 'custodian_0',
      role: 'custodian',
      x: CUSTODIAN_SPAWN[0], z: CUSTODIAN_SPAWN[1], rot: 0,
      state: 'ok',
      speed: 4.2,
      sprintSpeed: 4.2,
      sprinting: false,
      downTimer: 0,
      rescueTimer: 0,
      aiTarget: null,
      patrolIndex: 0,
    });
  }

  update(dt: number, localInput: { x: number; z: number; sprint?: boolean; interact?: boolean }) {
    if (this.phase !== 'playing') return;

    // ── Timer ──────────────────────────────────────────────────
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    // ── Move local unit ────────────────────────────────────────
    const local = this.units.find(u => u.id === this.localId)!;
    if (local && local.state === 'ok') {
      const len = Math.sqrt(localInput.x ** 2 + localInput.z ** 2);
      if (len > 0.01) {
        const nx = localInput.x / len;
        const nz = localInput.z / len;
        const spd = localInput.sprint ? local.sprintSpeed : local.speed;
        local.sprinting = !!localInput.sprint;
        local.x = clamp(local.x + nx * spd * dt, -29, 29);
        local.z = clamp(local.z + nz * spd * dt, -29, 29);
        local.rot = Math.atan2(nx, nz);
      } else {
        local.sprinting = false;
      }
    }

    // ── AI movement ───────────────────────────────────────────
    const custodian = this.units.find(u => u.role === 'custodian')!;
    this._updateAICivilians(dt, custodian);
    if (custodian.id !== this.localId) this._updateAICustodian(dt, custodian);

    // ── Task progress ─────────────────────────────────────────
    this.tasks.forEach(task => { task.workerCount = 0; });
    for (const unit of this.units) {
      if (unit.role !== 'civilian' || unit.state !== 'ok') continue;
      for (const task of this.tasks) {
        if (task.done) continue;
        if (dist(unit.x, unit.z, task.x, task.z) < 1.5) {
          task.workerCount++;
        }
      }
    }
    for (const task of this.tasks) {
      if (task.done) continue;
      if (task.workerCount > 0) {
        const bonus = task.workerCount >= 2 ? 1.4 : 1.0;
        task.progress = Math.min(1, task.progress + this.taskRate * bonus * dt);
        if (task.progress >= 1) task.done = true;
      }
    }
    const doneTasks = this.tasks.filter(t => t.done).length;
    if (doneTasks >= 4) {
      this.exits.forEach(e => { if (!e.active) e.activating = true; });
    }

    // ── Exit activation ───────────────────────────────────────
    for (const exit of this.exits) {
      if (!exit.activating || exit.active) continue;
      let hasWorker = false;
      for (const unit of this.units) {
        if (unit.role !== 'civilian' || unit.state !== 'ok') continue;
        if (dist(unit.x, unit.z, exit.x, exit.z) < 1.5) {
          hasWorker = true;
          break;
        }
      }
      if (hasWorker) {
        exit.activateProgress = Math.min(1, exit.activateProgress + (1 / 12) * dt);
        if (exit.activateProgress >= 1) exit.active = true;
      }
    }

    // Any civilian on an active exit escapes
    for (const unit of this.units) {
      if (unit.role !== 'civilian' || unit.state !== 'ok') continue;
      for (const exit of this.exits) {
        if (exit.active && dist(unit.x, unit.z, exit.x, exit.z) < 1.5) {
          unit.state = 'escaped';
        }
      }
    }

    // ── Down / capture timers ─────────────────────────────────
    for (const unit of this.units) {
      if (unit.state === 'down') {
        unit.downTimer -= dt;
        if (unit.downTimer <= 0) {
          unit.state = 'captured';
          unit.downTimer = 0;
        }
      }
    }

    // ── Rescue ────────────────────────────────────────────────
    for (const downed of this.units) {
      if (downed.state !== 'down') continue;
      let rescuer = false;
      for (const helper of this.units) {
        if (helper.role !== 'civilian' || helper.state !== 'ok') continue;
        if (helper.id === downed.id) continue;
        if (dist(helper.x, helper.z, downed.x, downed.z) < 1.5) {
          rescuer = true;
          break;
        }
      }
      if (rescuer) {
        downed.rescueTimer += dt;
        if (downed.rescueTimer >= 3) {
          downed.state = 'ok';
          downed.rescueTimer = 0;
          downed.downTimer = 0;
        }
      } else {
        downed.rescueTimer = 0;
      }
    }

    // ── Static warning ────────────────────────────────────────
    // (computed in getState)

    // ── Win / Lose check ──────────────────────────────────────
    const escaped  = this.units.filter(u => u.role === 'civilian' && u.state === 'escaped').length;
    const captured = this.units.filter(u => u.role === 'civilian' && u.state === 'captured').length;
    const active   = this.units.filter(u => u.role === 'civilian' && (u.state === 'ok' || u.state === 'down')).length;

    if (escaped >= 3) { this.phase = 'civilian_win'; return; }
    if (captured >= 3) { this.phase = 'custodian_win'; return; }
    if (active === 0 && escaped < 3) { this.phase = 'custodian_win'; return; }
    if (this.timeLeft <= 0) {
      this.phase = escaped >= 3 ? 'civilian_win' : captured >= 3 ? 'custodian_win' : 'draw';
    }
  }

  private _updateAICivilians(dt: number, custodian: InternalUnit) {
    for (const unit of this.units) {
      if (unit.role !== 'civilian' || unit.id === this.localId) continue;
      if (unit.state !== 'ok') continue;

      const custDist = dist(unit.x, unit.z, custodian.x, custodian.z);

      if (custDist < 8) {
        // Flee away from custodian
        const dx = unit.x - custodian.x;
        const dz = unit.z - custodian.z;
        const len = Math.sqrt(dx * dx + dz * dz) || 1;
        unit.x = clamp(unit.x + (dx / len) * unit.sprintSpeed * dt, -29, 29);
        unit.z = clamp(unit.z + (dz / len) * unit.sprintSpeed * dt, -29, 29);
        unit.rot = Math.atan2(dx / len, dz / len);
        unit.sprinting = true;
        continue;
      }
      unit.sprinting = false;

      // Walk to nearest undone task
      const target = this.tasks.filter(t => !t.done).reduce((best: TaskPoint | null, t) => {
        if (!best) return t;
        return dist(unit.x, unit.z, t.x, t.z) < dist(unit.x, unit.z, best.x, best.z) ? t : best;
      }, null);

      if (!target) continue;
      const tdx = target.x - unit.x;
      const tdz = target.z - unit.z;
      const tlen = Math.sqrt(tdx * tdx + tdz * tdz);
      if (tlen > 1.0) {
        unit.x += (tdx / tlen) * unit.speed * dt;
        unit.z += (tdz / tlen) * unit.speed * dt;
        unit.rot = Math.atan2(tdx / tlen, tdz / tlen);
      }
    }
  }

  private _updateAICustodian(dt: number, custodian: InternalUnit) {
    if (custodian.state !== 'ok') return;

    // Find closest active civilian
    let closest: InternalUnit | null = null;
    let closestDist = Infinity;
    for (const u of this.units) {
      if (u.role !== 'civilian' || u.state !== 'ok') continue;
      const d = dist(custodian.x, custodian.z, u.x, u.z);
      if (d < closestDist) { closestDist = d; closest = u; }
    }

    if (closest && closestDist < 10) {
      // Chase
      const dx = closest.x - custodian.x;
      const dz = closest.z - custodian.z;
      const len = Math.sqrt(dx * dx + dz * dz) || 1;
      custodian.x += (dx / len) * custodian.speed * dt;
      custodian.z += (dz / len) * custodian.speed * dt;
      custodian.rot = Math.atan2(dx / len, dz / len);

      // Catch
      if (closestDist < 1.2) {
        closest.state = 'down';
        closest.downTimer = 35; // 35s to rescue
        closest.rescueTimer = 0;
      }
    } else {
      // Patrol between task points
      const ptIdx = custodian.patrolIndex % TASK_POSITIONS.length;
      const [px, pz] = TASK_POSITIONS[ptIdx];
      const dx = px - custodian.x;
      const dz = pz - custodian.z;
      const len = Math.sqrt(dx * dx + dz * dz) || 1;
      custodian.x += (dx / len) * custodian.speed * dt;
      custodian.z += (dz / len) * custodian.speed * dt;
      custodian.rot = Math.atan2(dx / len, dz / len);
      if (len < 2) custodian.patrolIndex++;
    }
  }

  getState(): MatchState {
    const custodian = this.units.find(u => u.role === 'custodian')!;
    const local     = this.units.find(u => u.id === this.localId)!;
    let staticWarning = 0;
    if (custodian && local) {
      const d = dist(local.x, local.z, custodian.x, custodian.z);
      staticWarning = d >= 12 ? 0 : 1 - (d - 2) / 10;
      staticWarning = clamp(staticWarning, 0, 1);
    }

    return {
      phase:         this.phase,
      timeLeft:      this.timeLeft,
      tasksDone:     this.tasks.filter(t => t.done).length,
      tasksTotal:    6,
      tasks:         this.tasks.map(t => ({ ...t })),
      exits:         this.exits.map(e => ({ ...e })),
      units:         this.units.map(u => ({
        id: u.id, role: u.role, x: u.x, z: u.z, rot: u.rot,
        state: u.state, speed: u.speed, sprintSpeed: u.sprintSpeed, sprinting: u.sprinting,
      })),
      staticWarning,
      custodianAlert: staticWarning > 0.3,
    };
  }

  localUnit(): Unit {
    const u = this.units.find(u => u.id === this.localId)!;
    return {
      id: u.id, role: u.role, x: u.x, z: u.z, rot: u.rot,
      state: u.state, speed: u.speed, sprintSpeed: u.sprintSpeed, sprinting: u.sprinting,
    };
  }
}
