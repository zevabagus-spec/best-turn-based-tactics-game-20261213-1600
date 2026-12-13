// Ashen Banner — the Hollow Court's brain. It scores every tile it could end
// on against every Warden it could hit from there, then takes the best line:
// kills first, then expected damage, minus how exposed the tile leaves it.
import {
  forecastAttack, hasLineOfSight, inRange, manhattan, reachableTiles, terrainAt,
} from './combat-rules.js';

/** How dangerous a tile is: Wardens who could reach and hit it next round. */
function exposure(state, unit, tile) {
  let danger = 0;
  for (const foe of state.units) {
    if (!foe.alive || foe.side === unit.side) continue;
    const reach = foe.move + foe.range[1];
    if (manhattan(foe, tile) <= reach) danger += Math.max(0, foe.atk - unit.def);
  }
  const ground = terrainAt(state, tile.x, tile.y);
  danger -= ground.def * 2 + (ground.cover > 0 ? 3 : 0);
  if (ground.name === 'Ember vent') danger += 9;
  if (ground.name === 'Dawn shrine') danger -= 4;
  return danger;
}

function attackScore(state, unit, tile, target) {
  const ghost = { ...unit, x: tile.x, y: tile.y };
  const fc = forecastAttack(state, ghost, target);
  let score = (fc.damage * fc.hit) / 100;
  if (fc.lethal) score += 40;
  if (target.cls === 'cleric') score += 5; // the Court hates a healer
  if (target.cls === 'mage') score += 3;
  if (fc.counter) score -= (fc.counter.damage * fc.counter.hit) / 160;
  return score;
}

/** Best Ember Nova centre for the Warlock, or null if no cluster is worth it. */
function bestNova(state, unit, tiles) {
  let best = null;
  for (const tile of tiles.values()) {
    for (let cy = tile.y - 3; cy <= tile.y + 3; cy++) {
      for (let cx = tile.x - 3; cx <= tile.x + 3; cx++) {
        if (Math.abs(cx - tile.x) + Math.abs(cy - tile.y) > 3) continue;
        let score = 0;
        for (const other of state.units) {
          if (!other.alive) continue;
          if (Math.abs(other.x - cx) <= 1 && Math.abs(other.y - cy) <= 1) {
            score += other.side === unit.side ? -14 : 11 + (other.hp <= 8 ? 25 : 0);
          }
        }
        score -= exposure(state, unit, tile) * 0.35;
        if (score > 16 && (!best || score > best.score)) {
          best = { score, moveTo: tile, centre: { x: cx, y: cy } };
        }
      }
    }
  }
  return best;
}

/**
 * Plan one enemy activation. Returns { moveTo, action } where action is
 * {type:'attack', target} | {type:'nova', centre} | {type:'wait'}.
 */
export function planEnemyActivation(state, unit) {
  const tiles = reachableTiles(state, unit);
  const wardens = state.units.filter((u) => u.alive && u.side !== unit.side);

  if (unit.cls === 'warlock' && unit.cooldown === 0) {
    const nova = bestNova(state, unit, tiles);
    if (nova) return { moveTo: nova.moveTo, action: { type: 'nova', centre: nova.centre } };
  }

  let best = null;
  for (const tile of tiles.values()) {
    const ghost = { ...unit, x: tile.x, y: tile.y };
    for (const target of wardens) {
      if (!inRange(ghost, target)) continue;
      if (!hasLineOfSight(state, ghost, target)) continue;
      const score = attackScore(state, unit, tile, target)
        - exposure(state, unit, tile) * 0.45
        - tile.cost * 0.05;
      if (!best || score > best.score) {
        best = { score, moveTo: tile, action: { type: 'attack', target } };
      }
    }
  }
  if (best) return best;

  // Nobody in reach: advance on the nearest Warden, preferring safe ground,
  // and keep ranged units from walking into melee they cannot answer.
  let advance = null;
  for (const tile of tiles.values()) {
    const nearest = Math.min(...wardens.map((w) => manhattan(tile, w)));
    let score = -nearest * 3 - exposure(state, unit, tile) * 0.5;
    if (unit.range[0] > 1 && nearest <= 1) score -= 12;
    if (!advance || score > advance.score) advance = { score, moveTo: tile };
  }
  return { moveTo: advance.moveTo, action: { type: 'wait' } };
}
