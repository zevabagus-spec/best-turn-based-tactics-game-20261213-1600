// Ashen Banner — screenshot scenes behind ?shot=cover|nova|boss|victory.
// Each stages a real mid-battle state (positions, wounds, statuses, a hovered
// forecast) and lets the normal renderer draw it, so every screenshot is the
// game's own code rendering a state the rules can actually reach.
import { startBattle } from './combat-rules.js';

function place(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name)
    ?? state.units.find((u) => u.name.startsWith(name));
  unit.x = x;
  unit.y = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function activate(state, unit) {
  state.queue = [unit.id,
    ...state.units.filter((u) => u.alive && u.id !== unit.id)
      .sort((a, b) => b.spd - a.spd).map((u) => u.id)];
  state.activeId = unit.id;
  unit.hasMoved = false;
  unit.hasActed = false;
}

export function stageShot(name, game, ui) {
  ui.clearLog();
  ui.hideOverlay();
  if (name === 'nova') return novaScene(game, ui);
  if (name === 'boss') return bossScene(game, ui);
  if (name === 'victory') return victoryScene(game, ui);
  return coverScene(game, ui);
}

// Cover: the ford fight at its height — Wren on high ground lining up a
// Piercing Shot, forecast open, move-range and turn order all readable.
function coverScene(game, ui) {
  const state = startBattle(0, 'standard', game.mods, {});
  game.state = state;
  state.round = 3;
  const branna = place(state, 'Ser Branna', 6, 4, 24);
  branna.shield = 7;
  place(state, 'Wren', 2, 5, 17);
  place(state, 'Old Caspian', 4, 6, 18);
  place(state, 'Sister Lio', 4, 5, 21);
  place(state, 'Fenn', 8, 4, 15);
  place(state, 'Hollow Husk A', 7, 4, 13);
  place(state, 'Hollow Husk B', 8, 6, 22);
  place(state, 'Cinder Spitter A', 9, 3, 11).burning = 2;
  place(state, 'Hollow Husk C', 8, 7, 9);
  place(state, 'Pale Wraith', 10, 6, 18);
  place(state, 'Cinder Spitter B', 10, 8, 17);
  activate(state, branna);
  game.mode = 'move';
  game.hover = { x: 7, y: 4 };
  game.cursor = { x: 7, y: 4 };
  game.inspectedId = branna.id;
  ui.logLine('▶ Ser Branna (Banner Knight) — move, then act, in any order.', 'info');
  ui.logLine('🛡 Ser Branna\'s Shield Wall covers 3 Warden(s).', 'good');
  ui.logLine('Fenn hits Hollow Husk C for 8 (flanking) (9♥ left).', 'good');
  ui.logLine('Cinder Spitter A misses Ser Branna — rolled 71 vs 64% (cover).', 'good');
  ui.render();
}

// Nova: Caspian about to drop Ember Nova on a garrison cluster in the ruins,
// with the 3×3 blast preview and its caught list in the forecast.
function novaScene(game, ui) {
  const state = startBattle(1, 'standard', game.mods, {});
  game.state = state;
  state.round = 2;
  place(state, 'Ser Branna', 7, 4, 27).shield = 5;
  place(state, 'Wren', 3, 6, 20);
  const caspian = place(state, 'Old Caspian', 6, 5, 16);
  place(state, 'Sister Lio', 7, 7, 19);
  place(state, 'Fenn', 3, 5, 22);
  place(state, 'Hollow Husk A', 4, 3, 18);
  place(state, 'Hollow Husk B', 6, 3, 22);
  place(state, 'Grave Brute', 5, 2, 31);
  place(state, 'Cinder Spitter A', 3, 2, 17);
  place(state, 'Cinder Spitter B', 8, 2, 12);
  place(state, 'Pale Wraith', 8, 4, 18);
  place(state, 'Hollow Husk C', 5, 3, 14);
  activate(state, caspian);
  game.mode = 'ability';
  game.hover = { x: 5, y: 3 };
  game.cursor = { x: 5, y: 3 };
  game.inspectedId = caspian.id;
  ui.logLine('▶ Old Caspian (Ember Mage) — move, then act, in any order.', 'info');
  ui.logLine('✦ The shrine mends Hollow Husk B for 4.', 'info');
  ui.logLine('Grave Brute hits Ser Branna for 5 (5 soaked by shield) (27♥ left).', 'bad');
  ui.logLine('Wren hits Cinder Spitter B for 9 (12♥ left).', 'good');
  ui.render();
}

// Boss: Fenn shadowstepped into a flank on the Ash Warlock; the forecast
// shows the flanking bonus, the lethal line and the counterattack.
function bossScene(game, ui) {
  const state = startBattle(2, 'standard', game.mods, {});
  game.state = state;
  state.round = 4;
  place(state, 'Ser Branna', 5, 4, 19).shield = 7;
  place(state, 'Wren', 3, 5, 14);
  place(state, 'Old Caspian', 8, 5, 18);
  place(state, 'Sister Lio', 6, 6, 21);
  const fenn = place(state, 'Fenn', 4, 2, 17);
  const warlock = place(state, 'Ash Warlock', 5, 2, 9);
  warlock.marked = 2;
  place(state, 'Grave Brute', 6, 3, 24).burning = 1;
  place(state, 'Pale Wraith A', 2, 3, 12);
  place(state, 'Pale Wraith B', 9, 3, 18);
  place(state, 'Cinder Spitter A', 1, 1, 17);
  place(state, 'Cinder Spitter B', 10, 1, 8);
  place(state, 'Hollow Husk A', 4, 4, 16);
  place(state, 'Hollow Husk B', 7, 4, 22);
  activate(state, fenn);
  fenn.hasMoved = true;
  game.mode = 'attack';
  game.hover = { x: 5, y: 2 };
  game.cursor = { x: 5, y: 2 };
  game.inspectedId = fenn.id;
  ui.logLine('▶ Fenn (Vale Scout) — move, then act, in any order.', 'info');
  ui.logLine('🌫 Fenn shadowsteps across the field.', 'good');
  ui.logLine('☄ Ember Nova catches Grave Brute for 8 and sets them Burning.', 'good');
  ui.logLine('💛 Sister Lio mends Ser Branna for 9 and cleanses them.', 'good');
  ui.render();
}

// Victory: the campaign-complete sheet over the final battlefield.
function victoryScene(game, ui) {
  const state = startBattle(2, 'standard', game.mods, {});
  game.state = state;
  state.round = 6;
  place(state, 'Ser Branna', 5, 3, 16).shield = 3;
  place(state, 'Wren', 4, 4, 12);
  place(state, 'Old Caspian', 7, 4, 15);
  place(state, 'Sister Lio', 6, 5, 18);
  place(state, 'Fenn', 6, 2, 14);
  for (const unit of state.units) {
    if (unit.side === 'hollow') { unit.alive = false; unit.hp = 0; }
  }
  state.over = 'victory';
  game.mode = 'move';
  game.inspectedId = state.units[0].id;
  ui.logLine('Fenn hits Ash Warlock for 11 — critical! (flanking) — Ash Warlock falls!', 'good');
  ui.render();
  ui.showOverlay(`<div class="sheet"><div class="sheet-mark"></div>
    <h1>THE VALE IS FREE</h1><h2>Campaign complete on Standard</h2>
    <p>The Ash Warlock's banner burns down to a cinder, and the Dawn Wardens
    walk home under a clean sky.</p>
    <div class="final-stats">
      <div><b>21</b><span>Hollow felled</span></div>
      <div><b>412</b><span>Damage dealt</span></div>
      <div><b>188</b><span>Damage taken</span></div>
      <div><b>14</b><span>Rounds fought</span></div>
    </div>
    <div class="btn-row"><button class="big-btn primary" data-cmd="title">▶ Play again</button></div></div>`);
}
