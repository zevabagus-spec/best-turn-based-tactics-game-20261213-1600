// Ashen Banner — game controller: campaign flow, player input (mouse and
// keyboard), enemy activations, and narrating every resolution in the log.
import { BATTLES, CLASSES, COLS, DIFFICULTIES, ROWS, SQUAD, UPGRADES } from './maps-and-units.js';
import {
  activeUnit, advanceQueue, beginRound, checkBattleEnd, forecastAttack,
  hasLineOfSight, inBounds, inRange, manhattan, reachableTiles, resolveAttack,
  resolveNova, seededRng, startBattle, terrainAt, unitAt, upkeep,
} from './combat-rules.js';
import { planEnemyActivation } from './enemy-ai.js';
import {
  buildBoard, clearLog, els, flashTile, floatText, hideOverlay, logLine,
  renderBattle, showBanner, showOverlay,
} from './board-render.js';
import { setSoundEnabled, sfx, soundEnabled, startMusic } from './sound.js';
import { stageShot } from './shot-scenes.js';

const params = new URLSearchParams(location.search);
const rng = params.has('seed') ? seededRng(Number(params.get('seed'))) : Math.random;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const game = {
  battleIndex: 0,
  difficulty: 'standard',
  mods: { hp: 0, atk: 0, move: 0 },
  carriedHp: {},
  state: null,
  mode: 'move', // move | attack | ability
  cursor: { x: 0, y: 0 },
  hover: null,
  inspectedId: null,
  undoMove: null,
  busy: false,
  campaignStats: { dealt: 0, taken: 0, kills: 0, rounds: 0 },
};

const active = () => activeUnit(game.state);
const isPlayerTurn = () => active()?.side === 'dawn' && !game.state.over && !game.busy;

// ---------- view hints for the renderer ----------
function currentView() {
  const state = game.state;
  const unit = active();
  const view = { cursor: game.cursor, actions: [], forecast: null };
  view.inspected = state.units.find((u) => u.id === game.inspectedId) ?? unit;
  if (unit && unit.side === 'dawn' && !state.over) {
    if (!unit.hasMoved && game.mode === 'move') {
      view.moveTiles = new Set(reachableTiles(state, unit).keys());
      const hoverKey = game.hover ? `${game.hover.x},${game.hover.y}` : null;
      const reach = reachableTiles(state, unit);
      if (hoverKey && reach.has(hoverKey)) view.path = reach.get(hoverKey).path;
    }
    if (!unit.hasActed && game.mode === 'attack') {
      view.attackTiles = tilesInRange(unit, unit.range, 'hollow');
    }
    if (!unit.hasActed && game.mode === 'ability') {
      const ability = CLASSES[unit.cls].ability;
      if (ability?.kind === 'enemy') view.attackTiles = tilesInRange(unit, [2, 4], 'hollow');
      if (ability?.kind === 'ally') view.healTiles = tilesInRange(unit, [0, 3], 'dawn');
      if (ability?.kind === 'tile') {
        view.abilityTiles = tilesInRange(unit, [0, unit.cls === 'scout' ? 4 : 3], null);
        if (unit.cls === 'mage' && game.hover) view.aoeCentre = game.hover;
      }
    }
  }
  view.forecast = hoverForecast(unit);
  view.actions = actionButtons(unit);
  if (game.hover) {
    const hovered = unitAt(state, game.hover.x, game.hover.y);
    if (hovered) view.targetedId = hovered.id;
  }
  return view;
}

function tilesInRange(unit, range, side) {
  const tiles = new Set();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = manhattan(unit, { x, y });
      if (d < range[0] || d > range[1]) continue;
      if (!hasLineOfSight(game.state, unit, { x, y })) continue;
      if (side) {
        const occupant = unitAt(game.state, x, y);
        if (!occupant || occupant.side !== side) continue;
      }
      tiles.add(`${x},${y}`);
    }
  }
  return tiles;
}

function actionButtons(unit) {
  if (!unit || unit.side !== 'dawn' || game.state.over) {
    return [{ id: 'wait', icon: '⏳', name: 'Hollow turn', hint: 'The Court is moving…', disabled: true }];
  }
  const ability = CLASSES[unit.cls].ability;
  return [
    { id: 'move', icon: '👣', name: 'Move', hint: unit.hasMoved ? 'Already moved' : `Up to ${unit.move} tiles`,
      disabled: unit.hasMoved, armed: game.mode === 'move' },
    { id: 'attack', icon: '⚔', name: 'Attack', hint: unit.hasActed ? 'Already acted'
        : `Range ${unit.range[0]}–${unit.range[1]} · hover previews damage`,
      disabled: unit.hasActed, armed: game.mode === 'attack' },
    { id: 'ability', icon: ability?.icon ?? '✦', name: ability?.name ?? 'Ability',
      hint: !ability ? 'None' : unit.hasActed ? 'Already acted'
        : unit.cooldown > 0 ? `Ready in ${unit.cooldown} activation(s)`
        : ability.kind === 'self' ? 'Shield you + adjacent allies'
        : ability.kind === 'ally' ? 'Heal + cleanse an ally (range 3)'
        : ability.kind === 'enemy' ? 'Ignores cover/armour, +3 dmg'
        : unit.cls === 'mage' ? '3×3 blast, friendly fire!'
        : 'Teleport up to 4 tiles',
      disabled: !ability || unit.hasActed || unit.cooldown > 0, armed: game.mode === 'ability' },
    { id: 'wait', icon: '⏭', name: 'Wait / End', hint: 'End this activation (Space)' },
  ];
}

function hoverForecast(unit) {
  if (!game.hover || !unit) return null;
  const state = game.state;
  const target = unitAt(state, game.hover.x, game.hover.y);
  const ground = terrainAt(state, game.hover.x, game.hover.y);
  if (unit.side === 'dawn' && game.mode === 'ability' && unit.cls === 'mage' && !unit.hasActed) {
    const caught = state.units.filter((u) => u.alive
      && Math.abs(u.x - game.hover.x) <= 1 && Math.abs(u.y - game.hover.y) <= 1);
    return { title: '☄ Ember Nova — 3×3 blast',
      rows: [['Damage', '8 + Burning', ''],
        ['Caught', caught.map((u) => u.name).join(', ') || 'nobody', caught.some((u) => u.side === 'dawn') ? 'why' : 'why-good']] };
  }
  if (unit.side === 'dawn' && target && target.side === 'hollow' && !unit.hasActed) {
    const piercing = game.mode === 'ability' && unit.cls === 'archer';
    const range = piercing ? [2, 4] : unit.range;
    if (inRange(unit, target, range) && hasLineOfSight(state, unit, target)) {
      const fc = forecastAttack(state, unit, target,
        piercing ? { ignoreCover: true, bonusDamage: 3 } : {});
      const rows = [
        ['Hit chance', `${fc.hit}%`, fc.hit >= 75 ? 'why-good' : 'why'],
        ['Damage', `${fc.damage}${fc.lethal ? ' — LETHAL ☠' : ''} · crit ${fc.critChance}% → ${fc.critDamage}`,
          fc.lethal ? 'why-good' : ''],
        ...fc.reasons.slice(0, 2).map((r) => [r.good ? 'In your favour' : 'Against you', r.text, r.good ? 'why-good' : 'why']),
      ];
      if (target.shield > 0) rows.push(['Shield', `absorbs ${target.shield} first`, 'why']);
      rows.push(['Counterattack', fc.counter
        ? `${fc.counter.hit}% for ${fc.counter.damage}` : 'none — out of their range',
        fc.counter ? 'why' : 'why-good']);
      return { title: `${unit.name} ⚔ ${target.name} (${target.hp}♥)`, rows };
    }
    if (!hasLineOfSight(state, unit, target)) {
      return { title: `${target.name} — no line of sight`,
        rows: [['Blocked by', 'a ruined wall', 'why'], ['Tip', 'move to a flank or higher tile', '']] };
    }
    return { title: `${target.name} — out of range`,
      rows: [['Distance', `${manhattan(unit, target)} tiles`, 'why'],
        ['Your range', `${range[0]}–${range[1]}`, '']] };
  }
  if (unit.side === 'dawn' && game.mode === 'ability' && unit.cls === 'cleric'
      && target && target.side === 'dawn') {
    return { title: `💛 Radiant Mend → ${target.name}`,
      rows: [['Heals', `${Math.min(12, target.maxHp - target.hp)} HP`, 'why-good'],
        ['Also', 'cleanses Burning and Marked', '']] };
  }
  return { title: ground.name,
    rows: [['Move cost', ground.cost === Infinity ? 'impassable' : `${ground.cost}`, ''],
      ['Defence', ground.def ? `+${ground.def}` : '—', ground.def ? 'why-good' : ''],
      ['Cover vs ranged', ground.cover ? `${ground.cover}%` : '—', ground.cover ? 'why-good' : ''],
      ...(ground.name === 'Dawn shrine' ? [['Shrine', 'heals 4 at activation start', 'why-good']] : []),
      ...(ground.name === 'Ember vent' ? [['Vent', 'burns for 4 at activation start', 'why']] : [])] };
}

const render = () => renderBattle(game.state, currentView());

// ---------- narrating resolution ----------
function narrate(events) {
  for (const event of events) {
    const a = event.attacker; const d = event.defender;
    if (event.kind === 'hit' || event.kind === 'counter-hit') {
      flashTile(d.x, d.y, 'hit');
      floatText(d.x, d.y, event.crit ? `CRIT −${event.amount}` : `−${event.amount}`,
        event.crit ? 'crit' : 'dmg');
      logLine(`${event.kind === 'counter-hit' ? '↩ Counter: ' : ''}${a.name} hits ${d.name} for ${event.amount}`
        + `${event.soaked ? ` (${event.soaked} soaked by shield)` : ''}`
        + `${event.crit ? ' — critical!' : ''}${event.flank ? ' (flanking)' : ''}`
        + `${event.died ? ` — ${d.name} falls!` : ` (${d.hp}♥ left)`}`,
        d.side === 'hollow' ? 'good' : 'bad');
      sfx[event.crit ? 'crit' : 'hit']();
      if (event.died) sfx.death();
    } else if (event.kind === 'miss' || event.kind === 'counter-miss') {
      flashTile(d.x, d.y, 'miss');
      floatText(d.x, d.y, 'MISS', 'miss');
      logLine(`${a.name} misses ${d.name} — rolled ${event.roll} vs ${event.needed}% (${event.why}).`,
        a.side === 'dawn' ? 'bad' : 'good');
      sfx.miss();
    } else if (event.kind === 'nova') {
      flashTile(d.x, d.y, 'hit');
      floatText(d.x, d.y, `−${event.amount} 🔥`, 'dmg');
      logLine(`☄ Ember Nova catches ${d.name} for ${event.amount} and sets them Burning`
        + `${event.died ? ` — ${d.name} falls!` : ''}.`, d.side === 'hollow' ? 'good' : 'bad');
    } else if (event.kind === 'burn') {
      floatText(d.x, d.y, `−${event.amount} 🔥`, 'dmg');
      logLine(`🔥 ${d.name} burns for ${event.amount}${event.died ? ' and falls!' : ''}.`,
        d.side === 'hollow' ? 'good' : 'bad');
    } else if (event.kind === 'vent') {
      floatText(d.x, d.y, `−${event.amount} 🌋`, 'dmg');
      logLine(`🌋 The ember vent scorches ${d.name} for ${event.amount}.`,
        d.side === 'hollow' ? 'good' : 'bad');
    } else if (event.kind === 'shrine') {
      floatText(d.x, d.y, `+${event.amount} ✦`, 'heal');
      logLine(`✦ The shrine mends ${d.name} for ${event.amount}.`, 'info');
    }
  }
}

// ---------- activation flow ----------
async function beginActivation() {
  const state = game.state;
  const unit = active();
  if (!unit || state.over) return finishIfOver();
  game.mode = unit.hasMoved ? 'attack' : 'move';
  game.undoMove = null;
  game.cursor = { x: unit.x, y: unit.y };
  game.inspectedId = unit.id;
  const events = upkeep(state, unit);
  if (events.length) { narrate(events); render(); await wait(650); }
  if (state.over) return finishIfOver();
  if (!unit.alive) { state.queue.shift(); advanceQueue(state); return beginActivation(); }
  render();
  if (unit.side === 'hollow') {
    game.busy = true;
    render();
    await wait(520);
    await runEnemyActivation(unit);
    game.busy = false;
  } else {
    sfx.turn();
    logLine(`▶ ${unit.name} (${CLASSES[unit.cls].title}) — move, then act, in any order.`, 'info');
    render();
  }
}

async function endActivation() {
  const state = game.state;
  if (state.over) return finishIfOver();
  state.queue.shift();
  if (!advanceQueue(state)) {
    state.round += 1;
    game.campaignStats.rounds += 1;
    showBanner(`ROUND ${state.round}`);
    logLine(`— Round ${state.round} —`, 'info');
    beginRound(state);
    render();
    await wait(700);
  }
  await beginActivation();
}

async function runEnemyActivation(unit) {
  const state = game.state;
  logLine(`▶ ${unit.name} stirs…`, '');
  const plan = planEnemyActivation(state, unit);
  if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
    unit.x = plan.moveTo.x;
    unit.y = plan.moveTo.y;
    unit.hasMoved = true;
    sfx.move();
    render();
    await wait(480);
  }
  if (plan.action.type === 'attack' && plan.action.target.alive) {
    unit.hasActed = true;
    sfx.swing();
    narrate(resolveAttack(state, unit, plan.action.target, rng));
    render();
    await wait(800);
  } else if (plan.action.type === 'nova') {
    unit.hasActed = true;
    unit.cooldown = CLASSES[unit.cls].ability.cooldown;
    sfx.nova();
    showBanner('☄ EMBER NOVA');
    narrate(resolveNova(state, unit, plan.action.centre, rng));
    render();
    await wait(950);
  } else {
    logLine(`${unit.name} advances and waits.`, '');
    await wait(300);
  }
  render();
  await endActivation();
}

function finishIfOver() {
  const state = game.state;
  if (!state.over) return;
  render();
  game.campaignStats.dealt += state.stats.dealt;
  game.campaignStats.taken += state.stats.taken;
  game.campaignStats.kills += state.stats.kills;
  if (state.over === 'defeat') {
    sfx.defeat();
    showBanner('THE BANNER FALLS');
    showOverlay(`<div class="sheet"><div class="sheet-mark"></div>
      <h1>DEFEAT</h1><h2>${state.spec.name}</h2>
      <p>The Hollow Court holds the field — this time. Terrain, flanking and the
      forecast panel are your friends: check the counterattack before you commit.</p>
      <div class="btn-row"><button class="big-btn primary" data-cmd="retry">↺ Retry this battle</button>
      <button class="big-btn" data-cmd="title">Title screen</button></div></div>`);
    return;
  }
  sfx.victory();
  for (const unit of state.units) {
    if (unit.side === 'dawn') game.carriedHp[unit.name] = unit.alive ? unit.hp : 1;
  }
  if (game.battleIndex >= BATTLES.length - 1) {
    const s = game.campaignStats;
    showOverlay(`<div class="sheet"><div class="sheet-mark"></div>
      <h1>THE VALE IS FREE</h1><h2>Campaign complete on ${DIFFICULTIES[game.difficulty].name}</h2>
      <p>The Ash Warlock's banner burns down to a cinder, and the Dawn Wardens
      walk home under a clean sky.</p>
      <div class="final-stats">
        <div><b>${s.kills}</b><span>Hollow felled</span></div>
        <div><b>${s.dealt}</b><span>Damage dealt</span></div>
        <div><b>${s.taken}</b><span>Damage taken</span></div>
        <div><b>${s.rounds}</b><span>Rounds fought</span></div>
      </div>
      <div class="btn-row"><button class="big-btn primary" data-cmd="title">▶ Play again</button></div></div>`);
    return;
  }
  showBanner('VICTORY!');
  showOverlay(`<div class="sheet"><div class="sheet-mark"></div>
    <h1>VICTORY</h1><h2>${state.spec.name} — choose how the Wardens grow</h2>
    <p>Survivors carry their wounds into the next battle. Pick one boon:</p>
    <div class="upgrade-grid">${UPGRADES.map((u) => `
      <button class="upgrade-card" data-upgrade="${u.id}">
        <span class="u-icon">${u.icon}</span><b>${u.name}</b><span>${u.text}</span>
      </button>`).join('')}</div></div>`);
}

// ---------- player actions ----------
async function afterPlayerAction() {
  render();
  if (game.state.over) return finishIfOver();
  const unit = active();
  if (unit && unit.hasMoved && unit.hasActed) {
    game.busy = true;
    await wait(650);
    game.busy = false;
    await endActivation();
  }
}

function playerMove(unit, x, y) {
  const reach = reachableTiles(game.state, unit);
  if (!reach.has(`${x},${y}`) || (x === unit.x && y === unit.y)) return false;
  game.undoMove = { x: unit.x, y: unit.y };
  unit.x = x; unit.y = y; unit.hasMoved = true;
  game.mode = unit.hasActed ? 'move' : 'attack';
  sfx.move();
  logLine(`${unit.name} moves to ${terrainAt(game.state, x, y).name.toLowerCase()}.`, '');
  afterPlayerAction();
  return true;
}

function playerAttack(unit, target, piercing = false) {
  unit.hasActed = true;
  game.undoMove = null;
  sfx.swing();
  narrate(resolveAttack(game.state, unit, target, rng,
    piercing ? { ignoreCover: true, bonusDamage: 3 } : {}));
  if (piercing) unit.cooldown = CLASSES[unit.cls].ability.cooldown;
  afterPlayerAction();
}

function playerAbility(unit, x, y) {
  const ability = CLASSES[unit.cls].ability;
  const target = unitAt(game.state, x, y);
  if (ability.kind === 'self') {
    let shielded = 0;
    for (const ally of game.state.units) {
      if (ally.alive && ally.side === 'dawn' && manhattan(unit, ally) <= 1) {
        ally.shield = Math.max(ally.shield, 7);
        floatText(ally.x, ally.y, '🛡 +7', 'heal');
        shielded += 1;
      }
    }
    unit.hasActed = true;
    unit.cooldown = ability.cooldown;
    sfx.shield();
    logLine(`🛡 ${unit.name}'s Shield Wall covers ${shielded} Warden(s).`, 'good');
    afterPlayerAction();
    return true;
  }
  if (ability.kind === 'enemy' && target?.side === 'hollow'
      && inRange(unit, target, [2, 4]) && hasLineOfSight(game.state, unit, target)) {
    playerAttack(unit, target, true);
    return true;
  }
  if (ability.kind === 'ally' && target?.side === 'dawn' && manhattan(unit, target) <= 3) {
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    target.burning = 0;
    target.marked = 0;
    unit.hasActed = true;
    unit.cooldown = ability.cooldown;
    floatText(target.x, target.y, `+${healed} 💛`, 'heal');
    sfx.heal();
    logLine(`💛 ${unit.name} mends ${target.name} for ${healed} and cleanses them.`, 'good');
    afterPlayerAction();
    return true;
  }
  if (ability.kind === 'tile' && unit.cls === 'mage' && manhattan(unit, { x, y }) <= 3) {
    unit.hasActed = true;
    unit.cooldown = ability.cooldown;
    sfx.nova();
    showBanner('☄ EMBER NOVA');
    narrate(resolveNova(game.state, unit, { x, y }, rng));
    afterPlayerAction();
    return true;
  }
  if (ability.kind === 'tile' && unit.cls === 'scout' && manhattan(unit, { x, y }) <= 4
      && !target && terrainAt(game.state, x, y).cost !== Infinity) {
    game.undoMove = unit.hasMoved ? null : { x: unit.x, y: unit.y };
    unit.x = x; unit.y = y;
    unit.hasActed = true;
    unit.cooldown = ability.cooldown;
    sfx.move();
    logLine(`🌫 ${unit.name} shadowsteps across the field.`, 'good');
    afterPlayerAction();
    return true;
  }
  return false;
}

function onTile(x, y, kind) {
  game.hover = { x, y };
  game.cursor = { x, y };
  const occupant = unitAt(game.state, x, y);
  if (occupant) game.inspectedId = occupant.id;
  if (kind === 'hover') { render(); return; }
  if (!isPlayerTurn()) { render(); return; }
  const unit = active();
  sfx.select();
  if (game.mode === 'ability' && !unit.hasActed && playerAbility(unit, x, y)) return;
  if (occupant?.side === 'hollow' && !unit.hasActed
      && inRange(unit, occupant) && hasLineOfSight(game.state, unit, occupant)) {
    playerAttack(unit, occupant);
    return;
  }
  if (!unit.hasMoved && playerMove(unit, x, y)) return;
  render();
}

function onAction(id) {
  if (!isPlayerTurn()) return;
  const unit = active();
  if (id === 'wait') {
    unit.hasMoved = true;
    unit.hasActed = true;
    logLine(`${unit.name} waits.`, '');
    afterPlayerAction();
    return;
  }
  game.mode = id;
  if (id === 'ability' && CLASSES[unit.cls].ability?.kind === 'self') {
    playerAbility(unit, unit.x, unit.y);
    return;
  }
  sfx.select();
  render();
}

function undoMove() {
  const unit = active();
  if (!isPlayerTurn() || !game.undoMove || unit.hasActed) return;
  unit.x = game.undoMove.x;
  unit.y = game.undoMove.y;
  unit.hasMoved = false;
  game.undoMove = null;
  game.mode = 'move';
  logLine(`${unit.name} steps back. (Undo move)`, '');
  render();
}

// ---------- screens ----------
function showTitle() {
  showOverlay(`<div class="sheet"><div class="sheet-mark"></div>
    <h1>ASHEN BANNER</h1>
    <h2>A turn-based tactics campaign in three battles</h2>
    <p>Command five Dawn Wardens against the Hollow Court. Every unit acts in
    speed order — move and act in any order, flank for truer hits, hold the
    woods and hills, and always read the forecast before you commit.</p>
    <div class="roster">${SQUAD.map((member) => {
      const cls = CLASSES[member.cls];
      return `<div><span class="r-glyph">${cls.glyph}</span><b>${member.name}</b>
        ${cls.title}<br>${cls.ability.icon} ${cls.ability.name}</div>`;
    }).join('')}</div>
    <div class="btn-row">
      ${Object.entries(DIFFICULTIES).map(([id, d]) =>
        `<button class="big-btn ${id === 'standard' ? 'primary' : ''}" data-difficulty="${id}"
          title="${d.text}">▶ ${d.name}</button>`).join('')}
      <button class="big-btn" data-cmd="help">? How to play</button>
    </div>
    <p style="color:var(--ink-dim);font-size:13px">Mouse or keyboard · sound is synthesised ·
    no downloads, plays offline</p></div>`);
}

function showHelp(backToTitle) {
  showOverlay(`<div class="sheet"><h1 style="font-size:32px">HOW TO PLAY</h1>
    <div class="howto">
      <div><b>Turn order.</b> Units activate fastest-first, shown in the ribbon on top.
      On your activation you may <b>move once and act once, in any order</b> — or Wait.</div>
      <div><b>Forecast first.</b> Hover any enemy in range: hit chance, damage, crit,
      every modifier named, and the counterattack you would eat. No surprises.</div>
      <div><b>Positioning.</b> Flanking (an ally opposite the target) is +15% to hit and
      +2 damage. Cinderwood gives 20% cover vs ranged and +2 defence; high ground is
      +10% and +1 damage; walls block sight entirely.</div>
      <div><b>Abilities combine.</b> Shield Wall before the brute arrives, Shadowstep
      into a flank, Piercing Shot through cover, Ember Nova on a cluster
      (friendly fire!), Radiant Mend to cleanse Burning.</div>
      <div><b>Terrain bites.</b> Shrines heal 4 when your activation starts on one;
      ember vents burn for 4. Burning ticks for 3. Marked targets are +10% to hit.</div>
      <div><b>Keys.</b> Arrows/WASD move the cursor, Enter confirms, 1–4 pick an action,
      Tab inspects the next unit, U undoes a move, Esc cancels, Space waits.</div>
    </div>
    <div class="btn-row"><button class="big-btn primary" data-cmd="${backToTitle ? 'title' : 'close'}">
      ${backToTitle ? '← Back' : '▶ Back to battle'}</button></div></div>`);
}

function startCampaign(difficulty) {
  game.difficulty = difficulty;
  game.battleIndex = 0;
  game.mods = { hp: 0, atk: 0, move: 0 };
  game.carriedHp = {};
  game.campaignStats = { dealt: 0, taken: 0, kills: 0, rounds: 0 };
  startBattleAt(0);
}

function startBattleAt(index) {
  game.battleIndex = index;
  game.state = startBattle(index, game.difficulty, game.mods, game.carriedHp);
  game.busy = false;
  game.hover = null;
  clearLog();
  hideOverlay();
  logLine(game.state.spec.intro, 'info');
  logLine(`🎯 ${game.state.spec.objective}`, 'info');
  showBanner(game.state.spec.name.split('—')[1]?.trim().toUpperCase() ?? 'BATTLE');
  startMusic();
  beginActivation();
}

// ---------- wiring ----------
buildBoard(onTile);
els.actions.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (button) onAction(button.dataset.action);
});
els.overlay.addEventListener('click', (event) => {
  const difficulty = event.target.closest('[data-difficulty]')?.dataset.difficulty;
  const upgrade = event.target.closest('[data-upgrade]')?.dataset.upgrade;
  const cmd = event.target.closest('[data-cmd]')?.dataset.cmd;
  if (difficulty) startCampaign(difficulty);
  if (upgrade) {
    if (upgrade === 'vigor') {
      game.mods.hp += 6;
      for (const name of Object.keys(game.carriedHp)) game.carriedHp[name] += 6;
    }
    if (upgrade === 'edge') game.mods.atk += 2;
    if (upgrade === 'boots') game.mods.move += 1;
    logLine(`Boon chosen: ${UPGRADES.find((u) => u.id === upgrade).name}.`, 'info');
    startBattleAt(game.battleIndex + 1);
  }
  if (cmd === 'retry') startBattleAt(game.battleIndex);
  if (cmd === 'title') showTitle();
  if (cmd === 'help') showHelp(true);
  if (cmd === 'close') hideOverlay();
});
document.getElementById('btn-help').addEventListener('click', () => showHelp(false));
document.getElementById('btn-restart').addEventListener('click', () => {
  if (game.state) startBattleAt(game.battleIndex);
});
document.getElementById('btn-sound').addEventListener('click', (event) => {
  const on = setSoundEnabled(!soundEnabled());
  event.currentTarget.textContent = on ? '♪ Sound on' : '♪ Sound off';
  event.currentTarget.setAttribute('aria-pressed', String(on));
});

document.addEventListener('keydown', (event) => {
  if (!els.overlay.hidden) return;
  const key = event.key.toLowerCase();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[key]) {
    const [dx, dy] = moves[key];
    const x = Math.max(0, Math.min(COLS - 1, game.cursor.x + dx));
    const y = Math.max(0, Math.min(ROWS - 1, game.cursor.y + dy));
    onTile(x, y, 'hover');
    event.preventDefault();
  } else if (key === 'enter') {
    onTile(game.cursor.x, game.cursor.y, 'click');
  } else if (key === 'escape') {
    game.mode = active()?.hasMoved ? 'attack' : 'move';
    render();
  } else if (key === ' ') {
    onAction('wait');
    event.preventDefault();
  } else if (['1', '2', '3', '4'].includes(key)) {
    onAction(['move', 'attack', 'ability', 'wait'][Number(key) - 1]);
  } else if (key === 'u') {
    undoMove();
  } else if (key === 'tab') {
    const alive = game.state.units.filter((u) => u.alive);
    const index = alive.findIndex((u) => u.id === game.inspectedId);
    const next = alive[(index + 1) % alive.length];
    game.inspectedId = next.id;
    game.cursor = { x: next.x, y: next.y };
    game.hover = { x: next.x, y: next.y };
    render();
    event.preventDefault();
  }
});

// Boot: a staged screenshot scene, or the title over a live first battle.
game.state = startBattle(0, 'standard', game.mods, {});
if (params.has('shot')) {
  stageShot(params.get('shot'), game, {
    render, logLine, showBanner, showOverlay, hideOverlay, clearLog,
  });
} else {
  clearLog();
  logLine(game.state.spec.intro, 'info');
  game.cursor = { x: active().x, y: active().y };
  game.inspectedId = active().id;
  render();
  showTitle();
}
