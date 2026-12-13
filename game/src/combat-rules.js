// Ashen Banner — the rules: movement, sight lines, forecasts and resolution.
// Pure functions over a battle state; rendering and input live elsewhere.
import { BATTLES, CLASSES, COLS, DIFFICULTIES, ROWS, SQUAD, TERRAIN } from './maps-and-units.js';

let nextId = 1;

export function makeUnit(cls, name, side, x, y, mods = {}) {
  const base = CLASSES[cls];
  const maxHp = Math.round((base.hp + (mods.hp ?? 0)) * (mods.hpScale ?? 1));
  return {
    id: nextId++, cls, name, side, x, y,
    hp: maxHp, maxHp,
    move: base.move + (mods.move ?? 0),
    range: base.range, atk: base.atk + (mods.atk ?? 0), def: base.def,
    spd: base.spd, hit: base.hit,
    shield: 0, burning: 0, marked: 0, cooldown: 0,
    hasMoved: false, hasActed: false, alive: true,
  };
}

export function startBattle(index, difficulty, campaignMods, carriedHp = {}) {
  const spec = BATTLES[index];
  const diff = DIFFICULTIES[difficulty];
  const units = [];
  for (const [squadIndex, x, y] of spec.player) {
    const member = SQUAD[squadIndex];
    const unit = makeUnit(member.cls, member.name, 'dawn', x, y, campaignMods);
    if (carriedHp[member.name] !== undefined) {
      unit.hp = Math.max(1, Math.min(unit.maxHp, carriedHp[member.name]));
    }
    units.push(unit);
  }
  const enemyNames = {};
  for (const [cls, x, y] of spec.enemy) {
    enemyNames[cls] = (enemyNames[cls] ?? 0) + 1;
    const label = spec.enemy.filter(([c]) => c === cls).length > 1
      ? `${CLASSES[cls].title} ${'ABCDEFGH'[enemyNames[cls] - 1]}`
      : CLASSES[cls].title;
    units.push(makeUnit(cls, label, 'hollow', x, y,
      { hpScale: diff.enemyHp, atk: diff.enemyAtk }));
  }
  const state = {
    index, spec, difficulty, units, round: 1, queue: [], activeId: null,
    over: null, stats: { dealt: 0, taken: 0, kills: 0, misses: 0 },
  };
  beginRound(state);
  return state;
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (state, x, y) => TERRAIN[state.spec.rows[y][x]];
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
export const activeUnit = (state) =>
  state.units.find((u) => u.id === state.activeId) ?? null;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Initiative: fastest first; ties go to the Dawn, then to roster order. */
export function initiativeOrder(state) {
  return state.units.filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd
      || (a.side === b.side ? a.id - b.id : a.side === 'dawn' ? -1 : 1));
}

export function beginRound(state) {
  for (const unit of state.units) {
    unit.hasMoved = false;
    unit.hasActed = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;
  }
  state.queue = initiativeOrder(state).map((u) => u.id);
  advanceQueue(state);
}

/** Move the activation pointer to the next living unit; returns it or null. */
export function advanceQueue(state) {
  while (state.queue.length > 0) {
    const unit = state.units.find((u) => u.id === state.queue[0]);
    if (unit && unit.alive) {
      state.activeId = unit.id;
      return unit;
    }
    state.queue.shift();
  }
  state.activeId = null;
  return null;
}

/**
 * Dijkstra over terrain costs. Enemies block passage; allies may be passed
 * through but not stopped on. Wraiths and scouts treat rough ground as flat.
 * Returns a Map keyed "x,y" -> {x, y, cost, path:[{x,y}...]} of stopping tiles.
 */
export function reachableTiles(state, unit, budget = unit.move) {
  const key = (x, y) => `${x},${y}`;
  const best = new Map([[key(unit.x, unit.y),
    { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  const frontier = [...best.values()];
  const ignoresRough = unit.cls === 'wraith';
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cell = frontier.shift();
    if (cell.cost > (best.get(key(cell.x, cell.y))?.cost ?? Infinity)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cell.x + dx; const y = cell.y + dy;
      if (!inBounds(x, y)) continue;
      const terrain = terrainAt(state, x, y);
      if (terrain.cost === Infinity && !ignoresRough) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const step = ignoresRough ? 1 : terrain.cost;
      const cost = cell.cost + step;
      if (cost > budget) continue;
      if (cost < (best.get(key(x, y))?.cost ?? Infinity)) {
        const entry = { x, y, cost, path: [...cell.path, { x, y }] };
        best.set(key(x, y), entry);
        frontier.push(entry);
      }
    }
  }
  for (const [k, cell] of best) {
    const occupant = unitAt(state, cell.x, cell.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

/** Bresenham sight line; ruined walls block it, woods only give cover. */
export function hasLineOfSight(state, from, to) {
  let x = from.x; let y = from.y;
  const dx = Math.abs(to.x - from.x); const dy = Math.abs(to.y - from.y);
  const sx = from.x < to.x ? 1 : -1; const sy = from.y < to.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === to.x && y === to.y) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if ((x !== to.x || y !== to.y) && inBounds(x, y)
        && terrainAt(state, x, y).blocksSight) return false;
  }
  return true;
}

export const inRange = (unit, target, range = unit.range) => {
  const d = manhattan(unit, target);
  return d >= range[0] && d <= range[1];
};

/** An attacker flanks when an ally of theirs stands opposite across the target. */
export function isFlanking(state, attacker, target) {
  if (manhattan(attacker, target) !== 1) return false;
  const opposite = { x: target.x * 2 - attacker.x, y: target.y * 2 - attacker.y };
  const ally = inBounds(opposite.x, opposite.y) ? unitAt(state, opposite.x, opposite.y) : null;
  return Boolean(ally && ally.side === attacker.side && ally.id !== attacker.id);
}

/**
 * The full forecast the player sees before committing: hit chance with every
 * modifier named, damage, crit, and whether the defender will counter.
 */
export function forecastAttack(state, attacker, defender, options = {}) {
  const reasons = [];
  let hit = attacker.hit;
  const atkGround = terrainAt(state, attacker.x, attacker.y);
  const defGround = terrainAt(state, defender.x, defender.y);
  const ranged = manhattan(attacker, defender) > 1;
  if (defGround.cover > 0 && ranged && !options.ignoreCover) {
    hit -= defGround.cover;
    reasons.push({ text: `−${defGround.cover} cover (${defGround.name.toLowerCase()})`, good: false });
  }
  if (defender.cls === 'wraith' && defGround.cover > 0 && !options.ignoreCover) {
    hit -= 10;
    reasons.push({ text: '−10 wraith in the trees', good: false });
  }
  let damage = attacker.atk + (options.bonusDamage ?? 0);
  if (atkGround.name === 'High ground' && defGround.name !== 'High ground') {
    hit += 10; damage += 1;
    reasons.push({ text: '+10 high ground, +1 damage', good: true });
  }
  if (defGround.name === 'High ground' && atkGround.name !== 'High ground' && ranged) {
    hit -= 10;
    reasons.push({ text: '−10 shooting uphill', good: false });
  }
  const flank = isFlanking(state, attacker, defender);
  if (flank) {
    hit += 15; damage += 2;
    reasons.push({ text: '+15 flanking, +2 damage', good: true });
  }
  if (defender.marked > 0) {
    hit += 10;
    reasons.push({ text: '+10 marked target', good: true });
  }
  const armour = options.ignoreCover ? 0 : defender.def + defGround.def;
  damage = Math.max(1, damage - armour);
  if (armour > 0) reasons.push({ text: `armour soaks ${armour}`, good: false });
  hit = Math.max(5, Math.min(98, hit));
  const critChance = flank ? 20 : 10;
  const counter = defender.alive && inRange(defender, attacker)
    && hasLineOfSight(state, defender, attacker)
    ? forecastCounter(state, defender, attacker) : null;
  return {
    hit, damage, critChance, critDamage: Math.round(damage * 1.5),
    flank, reasons, counter,
    lethal: damage >= defender.hp + defender.shield,
  };
}

function forecastCounter(state, defender, attacker) {
  const hit = Math.max(5, Math.min(98, defender.hit - 10));
  const damage = Math.max(1, defender.atk - attacker.def
    - terrainAt(state, attacker.x, attacker.y).def);
  return { hit, damage };
}

/** Apply damage through shield first; returns what actually landed. */
export function dealDamage(state, target, amount, sourceSide) {
  const soaked = Math.min(target.shield, amount);
  target.shield -= soaked;
  const landed = amount - soaked;
  target.hp -= landed;
  if (sourceSide === 'dawn') state.stats.dealt += landed;
  if (target.side === 'dawn') state.stats.taken += landed;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    if (target.side === 'hollow') state.stats.kills += 1;
    return { landed, soaked, died: true };
  }
  return { landed, soaked, died: false };
}

/**
 * Resolve one attack (and its counter). Returns an event list the UI narrates:
 * each event says who, hit or miss, damage, crit, death, and why a miss missed.
 */
export function resolveAttack(state, attacker, defender, rng, options = {}) {
  const events = [];
  const fc = forecastAttack(state, attacker, defender, options);
  const roll = Math.floor(rng() * 100) + 1;
  if (roll <= fc.hit) {
    const crit = rng() * 100 < fc.critChance;
    const amount = crit ? fc.critDamage : fc.damage;
    const result = dealDamage(state, defender, amount, attacker.side);
    if (attacker.cls === 'spitter' && defender.alive) defender.burning = Math.max(defender.burning, 2);
    if (attacker.cls === 'scout' && defender.alive) defender.marked = Math.max(defender.marked, 2);
    events.push({ kind: 'hit', attacker, defender, amount: result.landed, soaked: result.soaked,
      crit, died: result.died, flank: fc.flank });
  } else {
    if (attacker.side === 'dawn') state.stats.misses += 1;
    const why = fc.reasons.filter((r) => !r.good).map((r) => r.text.replace(/^−\d+ /, ''))
      .join(', ') || 'a clean dodge';
    events.push({ kind: 'miss', attacker, defender, roll, needed: fc.hit, why });
  }
  if (defender.alive && fc.counter && !options.noCounter) {
    const counterRoll = Math.floor(rng() * 100) + 1;
    if (counterRoll <= fc.counter.hit) {
      const result = dealDamage(state, attacker, fc.counter.damage, defender.side);
      events.push({ kind: 'counter-hit', attacker: defender, defender: attacker,
        amount: result.landed, soaked: result.soaked, died: result.died });
    } else {
      events.push({ kind: 'counter-miss', attacker: defender, defender: attacker,
        roll: counterRoll, needed: fc.counter.hit, why: 'the counter went wide' });
    }
  }
  checkBattleEnd(state);
  return events;
}

/** Ember Nova: 3×3 blast, 8 damage, Burning — friend and foe alike. */
export function resolveNova(state, caster, centre, rng) {
  const events = [];
  for (const unit of state.units) {
    if (!unit.alive) continue;
    if (Math.abs(unit.x - centre.x) <= 1 && Math.abs(unit.y - centre.y) <= 1) {
      const result = dealDamage(state, unit, 8, caster.side);
      if (unit.alive) unit.burning = Math.max(unit.burning, 2);
      events.push({ kind: 'nova', attacker: caster, defender: unit,
        amount: result.landed, soaked: result.soaked, died: result.died });
    }
  }
  checkBattleEnd(state);
  return events;
}

/** Start-of-activation upkeep: burning ticks, shrines mend, vents scorch. */
export function upkeep(state, unit) {
  const events = [];
  if (unit.burning > 0) {
    unit.burning -= 1;
    const result = dealDamage(state, unit, 3, null);
    events.push({ kind: 'burn', defender: unit, amount: result.landed, died: result.died });
  }
  if (unit.marked > 0) unit.marked -= 1;
  const ground = terrainAt(state, unit.x, unit.y);
  if (unit.alive && ground.name === 'Dawn shrine' && unit.hp < unit.maxHp) {
    const healed = Math.min(4, unit.maxHp - unit.hp);
    unit.hp += healed;
    events.push({ kind: 'shrine', defender: unit, amount: healed });
  }
  if (unit.alive && ground.name === 'Ember vent') {
    const result = dealDamage(state, unit, 4, null);
    events.push({ kind: 'vent', defender: unit, amount: result.landed, died: result.died });
  }
  checkBattleEnd(state);
  return events;
}

export function checkBattleEnd(state) {
  if (state.over) return state.over;
  const dawnAlive = state.units.some((u) => u.alive && u.side === 'dawn');
  const hollowAlive = state.units.some((u) => u.alive && u.side === 'hollow');
  if (!hollowAlive) state.over = 'victory';
  else if (!dawnAlive) state.over = 'defeat';
  return state.over;
}

/** Deterministic RNG so screenshot scenes and tests replay exactly. */
export function seededRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
